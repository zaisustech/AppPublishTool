import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runSubmit } from "../../src/submit/index.js";
import { writeEasState } from "../../src/state/easState.js";
import { writeAppFacts } from "../../src/state/appFacts.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
  delete process.env.ZAPP_HOME_DIR;
});

function createEasExecutor(authenticated: boolean) {
  const executor = vi.fn().mockResolvedValueOnce({ stdout: "" }); // eas --version
  if (authenticated) {
    executor.mockResolvedValue({ stdout: "user@example.com" }); // eas whoami
  } else {
    executor.mockRejectedValue(new Error("not logged in")); // eas whoami
  }
  return executor;
}

async function writeVerifiedAndroidFacts(root: string, packageName = "com.example.app") {
  await writeAppFacts(root, {
    schemaVersion: 1,
    project: { type: "expo", name: "fixture" },
    platforms: {
      android: {
        enabled: true,
        packageName: {
          value: packageName,
          status: "VERIFIED",
          evidence: [{ source: "resolved-expo-config", detail: "fixture" }],
        },
      },
      ios: {
        enabled: true,
        bundleIdentifier: {
          value: "com.example.ios",
          status: "VERIFIED",
          evidence: [{ source: "resolved-expo-config", detail: "fixture" }],
        },
      },
    },
    capabilities: [],
    privacy: {},
    analysis: { understandingScore: 100 },
    blockers: [],
    conflicts: [],
    storeResources: [],
  });
}

async function writeAndroidAab(root: string) {
  const aabPath = path.join(root, "android", "app", "build", "outputs", "bundle", "release", "app-release.aab");
  await fs.mkdir(path.dirname(aabPath), { recursive: true });
  await fs.writeFile(aabPath, "fake aab");
  return aabPath;
}

describe("zapp submit", () => {
  it("dry-run reports build ID and auth status without calling submitBuild", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123" } });
    const easExecutor = createEasExecutor(true);

    const result = await runSubmit({ root, profile: "production", confirm: false, easExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.buildId).toBe("build-123");
    expect(result.authenticated).toBe(true);
    expect(result.submissionId).toBeUndefined();
    // Only checkEasAuth calls should have happened
    expect(easExecutor).toHaveBeenCalledTimes(2);
  });

  it("--confirm blocks when not authenticated", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123" } });
    const easExecutor = createEasExecutor(false);

    const result = await runSubmit({ root, profile: "production", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.authenticated).toBe(false);
    expect(result.submissionId).toBeUndefined();
  });

  it("--confirm blocks when no build ID available", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(true);

    const result = await runSubmit({ root, profile: "production", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.detail).toContain("No build ID");
  });

  it("--confirm submits build and persists submission ID", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "sub-456", status: "in-queue" }) });  // eas submit

    const result = await runSubmit({ root, buildId: "build-123", profile: "production", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.submissionId).toBe("sub-456");

    // Verify eas-state.json was written
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.ios?.lastSubmissionId).toBe("sub-456");
  });

  it("uses explicit --build-id over recorded state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "old-build" } });
    const easExecutor = createEasExecutor(true);

    const result = await runSubmit({ root, buildId: "explicit-build", profile: "production", confirm: false, easExecutor });
    expect(result.buildId).toBe("explicit-build");
  });

  it("dry-run resolves android local AAB and gpc auth state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    process.env.ZAPP_HOME_DIR = root;
    await writeVerifiedAndroidFacts(root, "com.example.app");
    const aabPath = await writeAndroidAab(root);
    await fs.mkdir(path.join(root, ".zapp"), { recursive: true });
    await fs.writeFile(path.join(root, ".zapp", "credentials.json"), JSON.stringify({
      android: { serviceAccountPath: "/tmp/service-account.json" },
    }));
    const gpcExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" }) // gpc --version
      .mockResolvedValueOnce({ stdout: "" }) // gpc apps details auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ title: "Example App" }) }); // gpc apps details lookup

    const result = await runSubmit({ root, profile: "production", platform: "android", confirm: false, gpcExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.mode).toBe("google-play");
    expect(result.track).toBe("production");
    expect(result.artifactPath).toBe(aabPath);
    expect(result.authenticated).toBe(true);
    expect(result.authProvider).toBe("GPC");
    expect(result.detail).toContain("Would upload");
  });

  it("--confirm uploads android AAB through gpc", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    process.env.ZAPP_HOME_DIR = root;
    await writeVerifiedAndroidFacts(root, "com.example.app");
    await writeAndroidAab(root);
    await fs.mkdir(path.join(root, ".zapp"), { recursive: true });
    await fs.writeFile(path.join(root, ".zapp", "credentials.json"), JSON.stringify({
      android: { serviceAccountPath: "/tmp/service-account.json" },
    }));
    const gpcExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" }) // gpc --version
      .mockResolvedValueOnce({ stdout: "" }) // gpc apps details auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ title: "Example App" }) }) // gpc apps details lookup
      .mockResolvedValueOnce({ stdout: JSON.stringify({ versionCode: 42 }) }); // gpc releases upload

    const result = await runSubmit({ root, profile: "production", platform: "android", confirm: true, gpcExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.authProvider).toBe("GPC");
    expect(result.track).toBe("production");
    expect(result.submissionId).toBe("42");
    expect(result.detail).toContain("version code 42");
  });

  it("blocks android submit when the local release AAB is missing", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeVerifiedAndroidFacts(root, "com.example.app");

    const result = await runSubmit({ root, profile: "production", platform: "android", confirm: false, gpcExecutor: vi.fn() });
    expect(result.detail).toContain("No release AAB found");
  });

  it("app-store mode returns an explicit unsupported submit status for iOS", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const result = await runSubmit({ root, mode: "app-store", platform: "ios", confirm: false });
    expect(result.mode).toBe("app-store");
    expect(result.statusCode).toBe("ios_submit_not_supported");
    expect(result.detail).toContain("not implemented yet");
  });
});
