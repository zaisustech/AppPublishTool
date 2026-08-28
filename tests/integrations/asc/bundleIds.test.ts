import { describe, it, expect, vi } from "vitest";
import { checkBundleId, createBundleId } from "../../../src/integrations/asc/bundleIds.js";

describe("ASC bundle-ID check", () => {
  const bundleIds = [
    { identifier: "com.example.app", name: "Example App" },
    { identifier: "com.other.app", name: "Other App" },
  ];

  it("finds an existing bundle ID", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(bundleIds) });
    const result = await checkBundleId("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.name).toBe("Example App");
  });

  it("reports not found when no match exists", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(bundleIds) });
    const result = await checkBundleId("com.unknown.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("No bundle ID found");
  });

  it("refuses to run when fact status is not VERIFIED", async () => {
    const executor = vi.fn();
    const result = await checkBundleId("com.example.app", "INFERRED", executor);
    expect(result.found).toBe(false);
    expect(result.refusal).toContain("INFERRED");
    expect(executor).not.toHaveBeenCalled();
  });

  it("handles JSON parse errors gracefully", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "not json" });
    const result = await checkBundleId("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("Failed to query bundle IDs");
  });
});

describe("ASC bundle-ID create", () => {
  it("creates a bundle ID when none exists", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // checkBundleId (list)
      .mockResolvedValueOnce({ stdout: "" });   // bundle-ids create
    const result = await createBundleId("com.new.app", "New App", executor);
    expect(result.created).toBe(true);
    expect(result.identifier).toBe("com.new.app");
    // Verify create was called with correct args
    const createCall = executor.mock.calls[1];
    expect(createCall[0]).toBe("asc");
    expect(createCall[1]).toContain("bundle-ids");
    expect(createCall[1]).toContain("create");
    expect(createCall[1]).toContain("--name");
    expect(createCall[1]).toContain("New App");
    expect(createCall[1]).toContain("--identifier");
    expect(createCall[1]).toContain("com.new.app");
  });

  it("refuses to create when bundle ID already exists", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify([{ identifier: "com.existing.app", name: "Existing" }]) });  // checkBundleId
    const result = await createBundleId("com.existing.app", "Existing", executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("already exists");
    // Verify create was never called
    expect(executor).toHaveBeenCalledTimes(1);
  });

  it("reports failure when asc command fails", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // checkBundleId
      .mockRejectedValueOnce(new Error("permission denied"));  // create fails
    const result = await createBundleId("com.new.app", "New App", executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("Failed to create bundle ID");
  });
});
