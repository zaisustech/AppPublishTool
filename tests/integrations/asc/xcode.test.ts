import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createPathSafeBuildRoot,
  detectLocalIosBuildTarget,
  ensureDevelopmentTeam,
  patchHermesTarPathHandling,
  validateLocalIosReleaseBundling,
} from "../../../src/integrations/asc/xcode.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("detectLocalIosBuildTarget", () => {
  it("prefers the scheme that matches the workspace basename when multiple schemes exist", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-xcode-target-"));
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "MathGamesforKids.xcworkspace"), { recursive: true });

    const result = await detectLocalIosBuildTarget(root, async () => ({
      stdout: JSON.stringify({
        workspace: {
          schemes: ["React-Core", "MathGamesforKids"],
        },
      }),
      stderr: "",
    }));

    expect(result).toEqual({
      found: true,
      target: {
        workspace: path.join(root, "ios", "MathGamesforKids.xcworkspace"),
        project: undefined,
        scheme: "MathGamesforKids",
      },
      detail: `Detected workspace ${path.join(root, "ios", "MathGamesforKids.xcworkspace")} with scheme MathGamesforKids`,
    });
  });
});

describe("ensureDevelopmentTeam", () => {
  it("adds DEVELOPMENT_TEAM and automatic signing to app target build settings", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-xcode-team-"));
    cleanupDirs.push(root);
    const projectDir = path.join(root, "ios", "MathGamesforKids.xcodeproj");
    await fs.mkdir(projectDir, { recursive: true });
    const pbxprojPath = path.join(projectDir, "project.pbxproj");
    await fs.writeFile(
      pbxprojPath,
      `buildSettings = {
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.app;
\t\t\t};\n`,
      "utf8"
    );

    const result = await ensureDevelopmentTeam({ project: projectDir, scheme: "MathGamesforKids" }, "L725DKGALU");
    const updated = await fs.readFile(pbxprojPath, "utf8");

    expect(result.updated).toBe(true);
    expect(updated).toContain("CODE_SIGN_STYLE = Automatic;");
    expect(updated).toContain("DEVELOPMENT_TEAM = L725DKGALU;");
  });
});

describe("createPathSafeBuildRoot", () => {
  it("creates a temporary no-space symlink root when the workspace path contains spaces", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp root with spaces "));
    cleanupDirs.push(root);

    const result = await createPathSafeBuildRoot(root);
    try {
      expect(result.root).not.toContain(" ");
      expect(await fs.readlink(result.root)).toBe(root);
    } finally {
      await result.cleanup();
    }
  });
});

describe("patchHermesTarPathHandling", () => {
  it("patches the Hermes helper to use path-safe tar execution", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-hermes-patch-"));
    cleanupDirs.push(root);
    const scriptDir = path.join(root, "node_modules", "react-native", "sdks", "hermes-engine", "utils");
    await fs.mkdir(scriptDir, { recursive: true });
    const scriptPath = path.join(scriptDir, "replace_hermes_version.js");
    await fs.writeFile(
      scriptPath,
      "const {execSync} = require('child_process');\n  execSync(`tar -xf ${tarballURLPath} -C ${finalLocation}`);\n",
      "utf8"
    );

    const result = await patchHermesTarPathHandling(root);
    const updated = await fs.readFile(scriptPath, "utf8");

    expect(result.patched).toBe(true);
    expect(updated).toContain("const {execFileSync} = require('child_process');");
    expect(updated).toContain("execFileSync('tar', ['-xf', tarballURLPath, '-C', finalLocation]);");
  });
});

describe("validateLocalIosReleaseBundling", () => {
  it("accepts a standard React Native release bundle script phase", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-xcode-bundle-ok-"));
    cleanupDirs.push(root);
    const projectDir = path.join(root, "ios", "MathGamesforKids.xcodeproj");
    await fs.mkdir(projectDir, { recursive: true });
    const pbxprojPath = path.join(projectDir, "project.pbxproj");
    await fs.writeFile(
      pbxprojPath,
      `name = "Bundle React Native code and images";
shellScript = "if [[ \\"$CONFIGURATION\\" = *Debug* ]]; then\\n  export SKIP_BUNDLING=1\\nfi\\nRN_XCODE_SCRIPT=\\"$(\\"$NODE_BINARY\\" --print \\"require('path').dirname(require.resolve('react-native/package.json')) + '/scripts/react-native-xcode.sh'\\")\\"\\n\\"$RN_XCODE_SCRIPT\\"\\n";
`,
      "utf8"
    );

    const result = await validateLocalIosReleaseBundling({ project: projectDir, scheme: "MathGamesforKids" });
    expect(result.valid).toBe(true);
    expect(result.detail).toContain("Detected a Release JS bundle phase");
  });

  it("rejects a project missing the React Native bundle phase", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-xcode-bundle-missing-"));
    cleanupDirs.push(root);
    const projectDir = path.join(root, "ios", "MathGamesforKids.xcodeproj");
    await fs.mkdir(projectDir, { recursive: true });
    await fs.writeFile(path.join(projectDir, "project.pbxproj"), "buildSettings = {};\n", "utf8");

    const result = await validateLocalIosReleaseBundling({ project: projectDir, scheme: "MathGamesforKids" });
    expect(result.valid).toBe(false);
    expect(result.detail).toContain('Missing "Bundle React Native code and images" build phase');
  });
});
