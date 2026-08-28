import { describe, it, expect, vi } from "vitest";
import { startBuild, getBuildStatus, submitBuild, getSubmitStatus } from "../../../src/integrations/eas/build.js";

describe("EAS startBuild", () => {
  it("parses build ID from single-object JSON response", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "build-123", status: "in-queue" }),
    });
    const result = await startBuild("production", executor);
    expect(result.buildId).toBe("build-123");
    expect(result.detail).toContain("Build started");
  });

  it("parses build ID from array JSON response", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([{ id: "build-456", status: "in-queue" }]),
    });
    const result = await startBuild("production", executor);
    expect(result.buildId).toBe("build-456");
  });

  it("throws when no recognizable ID field is present", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ status: "in-queue" }),
    });
    await expect(startBuild("production", executor)).rejects.toThrow("Failed to parse build ID");
  });

  it("throws with a clear message (not a raw SyntaxError) when output is not valid JSON", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: "warning: something printed before JSON output\n",
    });
    await expect(startBuild("production", executor)).rejects.toThrow("Failed to parse build ID");
  });

  it("passes correct args to eas build for ios", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "build-123" }),
    });
    await startBuild("development", executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("build");
    expect(args).toContain("-p");
    expect(args).toContain("ios");
    expect(args).toContain("-e");
    expect(args).toContain("development");
    expect(args).toContain("--non-interactive");
    expect(args).toContain("--json");
    expect(args).toContain("--no-wait");
  });

  it("passes correct args to eas build for android", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "build-789" }),
    });
    await startBuild("production", executor, "android");
    const args = executor.mock.calls[0][1];
    expect(args).toContain("build");
    expect(args).toContain("-p");
    expect(args).toContain("android");
    expect(args).toContain("-e");
    expect(args).toContain("production");
  });

  it("defaults to ios platform when not specified", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "build-100" }),
    });
    await startBuild("production", executor);
    const args = executor.mock.calls[0][1];
    const pIdx = args.indexOf("-p");
    expect(args[pIdx + 1]).toBe("ios");
  });
});

describe("EAS getBuildStatus", () => {
  it("returns found with status for recognized build ID", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "build-123", status: "finished" }),
    });
    const result = await getBuildStatus("build-123", executor);
    expect(result.found).toBe(true);
    expect(result.status).toBe("finished");
  });

  it("returns not-found for unrecognized build ID", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("not found"));
    const result = await getBuildStatus("unknown", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("not found");
  });
});

describe("EAS submitBuild", () => {
  it("parses submission ID from JSON response", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "sub-789", status: "in-queue" }),
    });
    const result = await submitBuild("build-123", "production", executor);
    expect(result.submissionId).toBe("sub-789");
    expect(result.detail).toContain("Submission started");
  });

  it("throws when no recognizable ID field is present", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ status: "in-queue" }),
    });
    await expect(submitBuild("build-123", "production", executor)).rejects.toThrow("Failed to parse submission ID");
  });

  it("throws with a clear message (not a raw SyntaxError) when output is not valid JSON", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: "warning: something printed before JSON output\n",
    });
    await expect(submitBuild("build-123", "production", executor)).rejects.toThrow("Failed to parse submission ID");
  });

  it("passes correct args to eas submit for ios", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "sub-789" }),
    });
    await submitBuild("build-123", "production", executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("submit");
    expect(args).toContain("-p");
    expect(args).toContain("ios");
    expect(args).toContain("--id");
    expect(args).toContain("build-123");
    expect(args).toContain("--non-interactive");
    expect(args).toContain("--json");
    expect(args).toContain("--no-wait");
  });

  it("passes correct args to eas submit for android", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "sub-111" }),
    });
    await submitBuild("build-456", "production", executor, "android");
    const args = executor.mock.calls[0][1];
    expect(args).toContain("submit");
    expect(args).toContain("-p");
    expect(args).toContain("android");
    expect(args).toContain("--id");
    expect(args).toContain("build-456");
  });

  it("defaults to ios platform when not specified", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "sub-222" }),
    });
    await submitBuild("build-100", "production", executor);
    const args = executor.mock.calls[0][1];
    const pIdx = args.indexOf("-p");
    expect(args[pIdx + 1]).toBe("ios");
  });
});

describe("EAS getSubmitStatus", () => {
  it("returns found with status for recognized submission ID", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ id: "sub-789", status: "finished" }),
    });
    const result = await getSubmitStatus("sub-789", executor);
    expect(result.found).toBe(true);
    expect(result.status).toBe("finished");
  });

  it("returns not-found for unrecognized submission ID", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("not found"));
    const result = await getSubmitStatus("unknown", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("not found");
  });
});
