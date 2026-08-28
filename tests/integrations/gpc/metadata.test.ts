import { describe, it, expect, vi } from "vitest";
import { validateMetadataTree, pushMetadataTree } from "../../../src/integrations/gpc/metadata.js";

function mockExecutor(stdout: string, error?: Error) {
  return vi.fn().mockImplementation(async () => {
    if (error) throw error;
    return { stdout };
  });
}

/** Mimics gpc metadata validate's real exit-1-with-issues behavior: the
 * command rejects (non-zero exit), but the real defaultGpcCommandExecutor
 * attaches the already-printed stdout to the rejected error (see
 * src/integrations/gpc/toolCheck.ts). */
function mockExecutorRejectingWithStdout(stdout: string) {
  const err = new Error("exit status 1") as Error & { stdout?: string };
  err.stdout = stdout;
  return vi.fn().mockImplementation(async () => {
    throw err;
  });
}

describe("GPC metadata validateMetadataTree", () => {
  it("returns empty array when there are zero issues", async () => {
    const executor = mockExecutor("[]");
    const issues = await validateMetadataTree("com.example.app", "./metadata", executor);
    expect(issues).toEqual([]);
    expect(executor).toHaveBeenCalledWith("gpc", [
      "metadata", "validate",
      "--app", "com.example.app",
      "--dir", "./metadata",
      "--output", "json",
    ], {});
  });

  it("returns parsed issues array", async () => {
    const payload = [
      { type: "missing_field", locale: "en-US", field: "description", message: "Description is empty" },
    ];
    const executor = mockExecutor(JSON.stringify(payload));
    const issues = await validateMetadataTree("com.example.app", "./metadata", executor);
    expect(issues).toHaveLength(1);
    expect(issues[0].locale).toBe("en-US");
    expect(issues[0].message).toBe("Description is empty");
  });

  it("does not access .data on parsed response", async () => {
    const executor = mockExecutor('[{"type":"ok","message":"clean"}]');
    const issues = await validateMetadataTree("com.example.app", "./metadata", executor);
    expect(Array.isArray(issues)).toBe(true);
    expect(issues).toHaveLength(1);
  });

  it("throws when the executor rejects with no captured stdout (a genuine failure to run)", async () => {
    const executor = mockExecutor("", new Error("command failed"));
    await expect(validateMetadataTree("com.example.app", "./metadata", executor))
      .rejects.toThrow("command failed");
  });

  it("returns the real issues array when gpc exits non-zero after printing them (its actual documented behavior for a tree with issues)", async () => {
    const payload = [
      { locale: "en-US", field: "title", message: "title.txt exceeds 30 characters" },
    ];
    const executor = mockExecutorRejectingWithStdout(JSON.stringify(payload));
    const issues = await validateMetadataTree("com.example.app", "./metadata", executor);
    expect(issues).toHaveLength(1);
    expect(issues[0].field).toBe("title");
    expect(issues[0].message).toContain("exceeds 30 characters");
  });
});

describe("GPC metadata pushMetadataTree", () => {
  it("returns success detail on push", async () => {
    const executor = mockExecutor(JSON.stringify({ status: "ok" }));
    const result = await pushMetadataTree("com.example.app", "./metadata", executor);
    expect(result.pushed).toBe(true);
    expect(result.detail).toContain("pushed successfully");
  });

  it("returns failure detail when executor rejects", async () => {
    const executor = mockExecutor("", new Error("push failed"));
    const result = await pushMetadataTree("com.example.app", "./metadata", executor);
    expect(result.pushed).toBe(false);
    expect(result.detail).toContain("push failed");
  });

  it("surfaces the real validation issues when gpc's pre-flight validation fails (its actual documented push behavior)", async () => {
    const payload = [{ locale: "en-US", field: "title", message: "title.txt exceeds 30 characters" }];
    const executor = mockExecutorRejectingWithStdout(JSON.stringify(payload));
    const result = await pushMetadataTree("com.example.app", "./metadata", executor);
    expect(result.pushed).toBe(false);
    expect(result.detail).toContain("exceeds 30 characters");
  });

  it("always includes --confirm flag in push calls", async () => {
    const executor = mockExecutor("{}");
    await pushMetadataTree("com.example.app", "./metadata", executor);
    const callArgs = executor.mock.calls[0][1];
    expect(callArgs).toContain("--confirm");
  });

  it("does not access .data on parsed response", async () => {
    const executor = mockExecutor('{"result":"done"}');
    const result = await pushMetadataTree("com.example.app", "./metadata", executor);
    expect(result.pushed).toBe(true);
  });
});
