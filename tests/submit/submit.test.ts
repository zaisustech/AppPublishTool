import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runSubmit } from "../../src/submit/index.js";
import { writeEasState } from "../../src/state/easState.js";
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

  it("--confirm submits android build and persists submission ID in android section", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { android: { lastBuildId: "build-android-123" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "sub-android-456", status: "in-queue" }) });  // eas submit

    const result = await runSubmit({ root, buildId: "build-android-123", profile: "production", platform: "android", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.submissionId).toBe("sub-android-456");

    // Verify eas-state.json was written to android section
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.android?.lastSubmissionId).toBe("sub-android-456");
    expect(state.ios?.lastSubmissionId).toBeUndefined();
  });

  it("resolves android build ID from state when not specified", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { android: { lastBuildId: "build-from-state" } });
    const easExecutor = createEasExecutor(true);

    const result = await runSubmit({ root, profile: "production", platform: "android", confirm: false, easExecutor });
    expect(result.buildId).toBe("build-from-state");
  });

  it("does not resolve ios build ID when platform is android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "ios-only-build" } });
    const easExecutor = createEasExecutor(true);

    const result = await runSubmit({ root, profile: "production", platform: "android", confirm: false, easExecutor });
    expect(result.buildId).toBeUndefined();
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
