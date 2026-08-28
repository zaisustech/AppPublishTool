import { describe, it, expect, vi } from "vitest";
import { checkBundleId, createBundleId } from "../../../src/integrations/asc/bundleIds.js";

describe("ASC bundle-ID check", () => {
  it("finds an existing bundle ID from attributes", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: [
          { id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.app", name: "Example App" } },
        ],
      }),
    });
    const result = await checkBundleId("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.name).toBe("Example App");
  });

  it("refuses to run when fact status is not VERIFIED", async () => {
    const executor = vi.fn();
    const result = await checkBundleId("com.example.app", "INFERRED", executor);
    expect(result.found).toBe(false);
    expect(result.refusal).toContain("INFERRED");
    expect(executor).not.toHaveBeenCalled();
  });
});

describe("ASC bundle-ID create", () => {
  it("creates a bundle id with uppercase IOS", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })
      .mockResolvedValueOnce({ stdout: "{}" });
    const result = await createBundleId("com.new.app", "New App", executor);
    expect(result.created).toBe(true);
    expect(executor).toHaveBeenLastCalledWith("asc", [
      "bundle-ids", "create", "--name", "New App", "--identifier", "com.new.app", "--platform", "IOS",
    ], {});
  });
});
