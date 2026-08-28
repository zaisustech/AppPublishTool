import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runBuild } from "../../src/build/index.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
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

describe("zapp build", () => {
  it("dry-run reports profile and auth status without calling startBuild", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(true);

    const result = await runBuild({ root, profile: "production", confirm: false, easExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.profile).toBe("production");
    expect(result.authenticated).toBe(true);
    expect(result.buildId).toBeUndefined();
    // Only checkEasAuth calls should have happened (2: version + whoami)
    expect(easExecutor).toHaveBeenCalledTimes(2);
  });

  it("--confirm blocks when not authenticated", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(false);

    const result = await runBuild({ root, profile: "production", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.authenticated).toBe(false);
    expect(result.buildId).toBeUndefined();
    expect(result.detail).toContain("required");
  });

  it("--confirm starts build and persists build ID when authenticated", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-789", status: "in-queue" }) });  // eas build

    const result = await runBuild({ root, profile: "development", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.buildId).toBe("build-789");
    expect(result.authenticated).toBe(true);

    // Verify eas-state.json was written
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.ios?.lastBuildId).toBe("build-789");
  });

  it("--confirm starts android build and persists build ID in android section", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-android-1", status: "in-queue" }) });  // eas build

    const result = await runBuild({ root, profile: "production", platform: "android", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.buildId).toBe("build-android-1");
    expect(result.authenticated).toBe(true);

    // Verify eas-state.json was written to android section
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.android?.lastBuildId).toBe("build-android-1");
    expect(state.ios?.lastBuildId).toBeUndefined();
  });

  it("dry-run mentions android when platform is android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(true);

    const result = await runBuild({ root, profile: "production", platform: "android", confirm: false, easExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.detail).toContain("Android");
    expect(result.detail).not.toContain("iOS");
  });

  it("--confirm returns immediately without waiting", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-789" }) });  // eas build

    const result = await runBuild({ root, profile: "production", confirm: true, easExecutor });
    // If it waited, this test would timeout. The fact it completes means it didn't wait.
    expect(result.buildId).toBe("build-789");
    // Verify no build:view call was made (would be waiting)
    for (const call of easExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ");
      expect(args).not.toContain("build:view");
    }
  });
});
