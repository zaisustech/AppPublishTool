import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { runStatus } from "../../src/status/index.js";
import { writeEasState } from "../../src/state/easState.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("zapp status", () => {
  it("reports 'no build known' when no ID flag and no recorded state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn();

    const result = await runStatus({ root, easExecutor });
    expect(result.build?.found).toBe(false);
    expect(result.build?.detail).toContain("no recorded build");
    expect(result.submission?.found).toBe(false);
    expect(result.submission?.detail).toContain("no recorded submission");
    expect(easExecutor).not.toHaveBeenCalled();
  });

  it("reports build and submission status when both IDs present", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123", lastSubmissionId: "sub-456" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-123", status: "finished" }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "sub-456", status: "in-progress" }) });

    const result = await runStatus({ root, easExecutor });
    expect(result.build?.found).toBe(true);
    expect(result.build?.status).toBe("finished");
    expect(result.submission?.found).toBe(true);
    expect(result.submission?.status).toBe("in-progress");
  });

  it("never calls startBuild or submitBuild", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123", lastSubmissionId: "sub-456" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-123", status: "finished" }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "sub-456", status: "finished" }) });

    await runStatus({ root, easExecutor });
    for (const call of easExecutor.mock.calls) {
      const cmd = call[0] as string;
      const args = (call[1] as string[]).join(" ");
      expect(cmd).toBe("eas");
      expect(args).not.toContain("build -p");
      expect(args).not.toContain("submit -p");
    }
  });

  it("uses explicit flags over recorded state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "old-build", lastSubmissionId: "old-sub" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "explicit-build", status: "in-progress" }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "old-sub", status: "finished" }) });

    const result = await runStatus({ root, buildId: "explicit-build", easExecutor });
    expect(result.build?.buildId).toBe("explicit-build");
    expect(result.build?.status).toBe("in-progress");
    // First call should be build:view with explicit-build
    const firstArgs = easExecutor.mock.calls[0][1] as string[];
    expect(firstArgs).toContain("explicit-build");
  });

  it("resolves android build and submission from state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, {
      ios: { lastBuildId: "ios-build", lastSubmissionId: "ios-sub" },
      android: { lastBuildId: "android-build", lastSubmissionId: "android-sub" },
    });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "android-build", status: "finished" }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "android-sub", status: "in-progress" }) });

    const result = await runStatus({ root, platform: "android", easExecutor });
    expect(result.build?.found).toBe(true);
    expect(result.build?.buildId).toBe("android-build");
    expect(result.submission?.found).toBe(true);
    expect(result.submission?.submissionId).toBe("android-sub");
  });

  it("does not resolve ios IDs when platform is android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "ios-only" } });
    const easExecutor = vi.fn();

    const result = await runStatus({ root, platform: "android", easExecutor });
    expect(result.build?.found).toBe(false);
    expect(result.build?.detail).toContain("no recorded build");
    expect(result.submission?.found).toBe(false);
    expect(easExecutor).not.toHaveBeenCalled();
  });

  it("defaults to ios platform when not specified", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "ios-build" } });
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "ios-build", status: "finished" }) });

    const result = await runStatus({ root, easExecutor });
    expect(result.build?.found).toBe(true);
    expect(result.build?.buildId).toBe("ios-build");
  });
});
