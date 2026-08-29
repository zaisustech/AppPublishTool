import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface AscLocalBuildTarget {
  workspace?: string;
  project?: string;
  scheme: string;
}

export interface IosReleaseBundlingValidationResult {
  valid: boolean;
  detail?: string;
}

function projectPathForTarget(target: { workspace?: string; project?: string }): string | null {
  if (target.project) {
    return path.join(target.project, "project.pbxproj");
  }
  if (target.workspace) {
    const containerDir = path.dirname(target.workspace);
    const baseName = path.basename(target.workspace, ".xcworkspace");
    return path.join(containerDir, `${baseName}.xcodeproj`, "project.pbxproj");
  }
  return null;
}

export interface XcodeListResult {
  project?: {
    schemes?: string[];
  };
  workspace?: {
    schemes?: string[];
  };
}

export type XcodeListExecutor = (
  args: string[]
) => Promise<{ stdout: string; stderr: string }>;

export const defaultXcodeListExecutor: XcodeListExecutor = (args) =>
  new Promise((resolve, reject) => {
    execFile("xcodebuild", args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`xcodebuild failed: ${stderr || error.message}`));
        return;
      }
      resolve({ stdout, stderr });
    });
  });

function isCandidate(name: string, ext: ".xcworkspace" | ".xcodeproj"): boolean {
  return name.endsWith(ext) && !name.startsWith("Pods") && !name.includes("/Pods/");
}

async function listCandidates(dir: string, ext: ".xcworkspace" | ".xcodeproj"): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && isCandidate(entry.name, ext))
      .map((entry) => path.join(dir, entry.name))
      .sort();
  } catch {
    return [];
  }
}

function extractSchemes(parsed: XcodeListResult): string[] {
  const schemes = parsed.workspace?.schemes ?? parsed.project?.schemes ?? [];
  return schemes.filter((scheme) => !scheme.startsWith("Pods-"));
}

function normalizeName(value: string): string {
  return value.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

function preferMatchingScheme(schemes: string[], containerPath: string): string | null {
  const containerBase = path.basename(containerPath, path.extname(containerPath));
  const exact = schemes.filter((scheme) => scheme === containerBase);
  if (exact.length === 1) return exact[0];

  const normalizedBase = normalizeName(containerBase);
  const normalized = schemes.filter((scheme) => normalizeName(scheme) === normalizedBase);
  if (normalized.length === 1) return normalized[0];

  return null;
}

export async function detectLocalIosBuildTarget(
  root: string,
  executor: XcodeListExecutor = defaultXcodeListExecutor
): Promise<{ found: boolean; target?: AscLocalBuildTarget; detail?: string }> {
  const iosDir = path.join(root, "ios");
  const workspaces = await listCandidates(iosDir, ".xcworkspace");
  const projects = await listCandidates(iosDir, ".xcodeproj");

  const workspace = workspaces.length === 1 ? workspaces[0] : undefined;
  const project = workspace ? undefined : projects.length === 1 ? projects[0] : undefined;

  if (!workspace && !project) {
    if (workspaces.length > 1) {
      return { found: false, detail: `Multiple iOS workspaces found in ${iosDir}; pass --workspace explicitly` };
    }
    if (projects.length > 1) {
      return { found: false, detail: `Multiple iOS projects found in ${iosDir}; pass --project explicitly` };
    }
    return { found: false, detail: `No iOS workspace or project found in ${iosDir}` };
  }

  const args = workspace
    ? ["-list", "-json", "-workspace", workspace]
    : ["-list", "-json", "-project", project as string];

  try {
    const { stdout } = await executor(args);
    const parsed = JSON.parse(stdout) as XcodeListResult;
    const schemes = extractSchemes(parsed);
    if (schemes.length === 0) {
      return { found: false, detail: `No shared iOS schemes found for ${workspace ?? project}` };
    }
    if (schemes.length > 1) {
      const preferred = preferMatchingScheme(schemes, workspace ?? (project as string));
      if (!preferred) {
        return { found: false, detail: `Multiple iOS schemes found for ${workspace ?? project}; pass --scheme explicitly` };
      }
      return {
        found: true,
        target: {
          workspace,
          project,
          scheme: preferred,
        },
        detail: `Detected ${workspace ? "workspace" : "project"} ${workspace ?? project} with scheme ${preferred}`,
      };
    }

    return {
      found: true,
      target: {
        workspace,
        project,
        scheme: schemes[0],
      },
      detail: `Detected ${workspace ? "workspace" : "project"} ${workspace ?? project} with scheme ${schemes[0]}`,
    };
  } catch (err) {
    return { found: false, detail: `Failed to inspect iOS project: ${(err as Error).message}` };
  }
}

export async function ensureDevelopmentTeam(
  target: { workspace?: string; project?: string },
  teamId: string
): Promise<{ updated: boolean; detail?: string }> {
  const pbxprojPath = projectPathForTarget(target);
  if (!pbxprojPath) {
    return { updated: false, detail: "No Xcode project found for local iOS build target" };
  }

  let contents: string;
  try {
    contents = await fs.readFile(pbxprojPath, "utf8");
  } catch (err) {
    return { updated: false, detail: `Failed to read Xcode project: ${(err as Error).message}` };
  }

  const blocks = contents.match(/buildSettings = \{[\s\S]*?PRODUCT_BUNDLE_IDENTIFIER = [^;]+;[\s\S]*?\};/g);
  if (!blocks || blocks.length === 0) {
    return { updated: false, detail: `No app target build settings with PRODUCT_BUNDLE_IDENTIFIER found in ${pbxprojPath}` };
  }

  let changed = false;
  let next = contents.replace(/buildSettings = \{[\s\S]*?PRODUCT_BUNDLE_IDENTIFIER = [^;]+;[\s\S]*?\};/g, (block) => {
    let updatedBlock = block;
    if (!updatedBlock.includes("DEVELOPMENT_TEAM =")) {
      updatedBlock = updatedBlock.replace(
        "PRODUCT_BUNDLE_IDENTIFIER =",
        `DEVELOPMENT_TEAM = ${teamId};\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER =`
      );
      changed = true;
    }
    if (!updatedBlock.includes("CODE_SIGN_STYLE =")) {
      updatedBlock = updatedBlock.replace(
        /CURRENT_PROJECT_VERSION = [^;]+;/,
        (match) => `CODE_SIGN_STYLE = Automatic;\n\t\t\t\t${match}`
      );
      changed = true;
    }
    return updatedBlock;
  });

  if (!changed) {
    return { updated: false, detail: `Development team already configured in ${pbxprojPath}` };
  }

  await fs.writeFile(pbxprojPath, next, "utf8");
  return { updated: true, detail: `Configured DEVELOPMENT_TEAM=${teamId} with automatic signing in ${pbxprojPath}` };
}

export async function validateLocalIosReleaseBundling(
  target: { workspace?: string; project?: string }
): Promise<IosReleaseBundlingValidationResult> {
  const pbxprojPath = projectPathForTarget(target);
  if (!pbxprojPath) {
    return { valid: false, detail: "No Xcode project found for local iOS build target" };
  }

  let contents: string;
  try {
    contents = await fs.readFile(pbxprojPath, "utf8");
  } catch (err) {
    return { valid: false, detail: `Failed to read Xcode project: ${(err as Error).message}` };
  }

  if (!contents.includes("Bundle React Native code and images")) {
    return {
      valid: false,
      detail: `Missing "Bundle React Native code and images" build phase in ${pbxprojPath} — Release builds will crash without an embedded JS bundle`,
    };
  }

  const bundlePhaseMatch = contents.match(
    /name = "Bundle React Native code and images";[\s\S]*?shellScript = "([\s\S]*?)";/m
  );

  if (!bundlePhaseMatch) {
    return {
      valid: false,
      detail: `Could not inspect the "Bundle React Native code and images" shell script in ${pbxprojPath}`,
    };
  }

  const shellScript = bundlePhaseMatch[1];
  const unescaped = shellScript.replace(/\\n/g, "\n").replace(/\\"/g, '"');

  if (!unescaped.includes("react-native-xcode.sh")) {
    return {
      valid: false,
      detail: `The "Bundle React Native code and images" phase in ${pbxprojPath} does not invoke react-native-xcode.sh — Release builds may launch without a JS bundle`,
    };
  }

  if (unescaped.includes("SKIP_BUNDLING=1") && !unescaped.includes('if [[ "$CONFIGURATION" = *Debug* ]]')) {
    return {
      valid: false,
      detail: `The "Bundle React Native code and images" phase in ${pbxprojPath} appears to skip bundling outside Debug builds`,
    };
  }

  return {
    valid: true,
    detail: `Detected a Release JS bundle phase in ${pbxprojPath}`,
  };
}

export async function createPathSafeBuildRoot(
  root: string
): Promise<{ root: string; cleanup: () => Promise<void>; detail?: string }> {
  if (!root.includes(" ")) {
    return { root, cleanup: async () => {} };
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-ios-build-"));
  const aliasRoot = path.join(tempDir, "workspace");
  await fs.symlink(root, aliasRoot, "dir");

  return {
    root: aliasRoot,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    },
    detail: `Using temporary no-space build root ${aliasRoot}`,
  };
}

export async function patchHermesTarPathHandling(
  root: string
): Promise<{ patched: boolean; detail?: string }> {
  const scriptPath = path.join(root, "node_modules", "react-native", "sdks", "hermes-engine", "utils", "replace_hermes_version.js");

  let contents: string;
  try {
    contents = await fs.readFile(scriptPath, "utf8");
  } catch (err) {
    return { patched: false, detail: `Failed to read Hermes helper: ${(err as Error).message}` };
  }

  if (contents.includes("execFileSync('tar'")) {
    return { patched: false, detail: "Hermes helper already patched for path-safe tar execution" };
  }

  const importNeedle = "const {execSync} = require('child_process');";
  const callNeedle = "  execSync(`tar -xf ${tarballURLPath} -C ${finalLocation}`);";

  if (!contents.includes(importNeedle) || !contents.includes(callNeedle)) {
    return { patched: false, detail: "Hermes helper did not match the expected tar invocation shape" };
  }

  const updated = contents
    .replace(importNeedle, "const {execFileSync} = require('child_process');")
    .replace(callNeedle, "  execFileSync('tar', ['-xf', tarballURLPath, '-C', finalLocation]);");

  await fs.writeFile(scriptPath, updated, "utf8");
  return { patched: true, detail: `Patched Hermes helper for path-safe tar execution at ${scriptPath}` };
}
