import { describe, it, expect, vi, afterEach } from "vitest";
import { checkAscToolAvailable } from "../../../src/integrations/asc/toolCheck.js";
import { checkAscAuth } from "../../../src/integrations/asc/auth.js";
import { findAscApp } from "../../../src/integrations/asc/apps.js";
import { checkBundleId, createBundleId } from "../../../src/integrations/asc/bundleIds.js";

describe("ASC tool check", () => {
  const originalPlatform = process.platform;

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: originalPlatform });
  });

  it("reports unable_to_run on non-darwin without invoking asc", async () => {
    Object.defineProperty(process, "platform", { value: "linux" });
    const executor = vi.fn();
    const result = await checkAscToolAvailable(executor);
    expect(result.available).toBe(false);
    expect(result.reason).toContain("macOS");
    expect(executor).not.toHaveBeenCalled();
  });

  it("reports unavailable when asc is not found on macOS", async () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const err = new Error("not found") as NodeJS.ErrnoException;
    err.code = "ENOENT";
    const executor = vi.fn().mockRejectedValue(err);
    const result = await checkAscToolAvailable(executor);
    expect(result.available).toBe(false);
    expect(result.reason).toContain("not found on PATH");
  });
});

describe("ASC auth check", () => {
  it("reports authenticated using the default credential when validation succeeds", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        credentials: [
          { name: "submit-app", isDefault: false, validation: "works" },
          { name: "automated-app-submission", isDefault: true, validation: "works" },
        ],
      }),
    });
    const result = await checkAscAuth(executor);
    expect(result.authenticated).toBe(true);
    expect(result.account).toBe("automated-app-submission");
  });
});

describe("ASC findApp", () => {
  it("uses the bundle-id filter and flattens attributes", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: [
          {
            id: "6805747041",
            type: "apps",
            attributes: { bundleId: "com.example.app", name: "Example App" },
          },
        ],
      }),
    });
    const result = await findAscApp("com.example.app", "VERIFIED", executor);
    expect(result).toMatchObject({
      found: true,
      appId: "6805747041",
      bundleIdentifier: "com.example.app",
      appName: "Example App",
    });
    expect(executor).toHaveBeenCalledWith("asc", [
      "apps", "list", "--bundle-id", "com.example.app", "--paginate", "--output", "json",
    ], {});
  });

  it("refuses to run when fact status is not VERIFIED", async () => {
    const executor = vi.fn();
    const result = await findAscApp("com.example.app", "INFERRED", executor);
    expect(result.found).toBe(false);
    expect(result.refusal).toContain("INFERRED");
    expect(executor).not.toHaveBeenCalled();
  });
});

describe("ASC bundle IDs", () => {
  it("lists all bundle ids and filters client-side on attributes.identifier", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: [
          { id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.app", name: "Example App" } },
          { id: "bid-2", type: "bundleIds", attributes: { identifier: "com.other.app", name: "Other App" } },
        ],
      }),
    });
    const result = await checkBundleId("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.name).toBe("Example App");
    expect(executor).toHaveBeenCalledWith("asc", [
      "bundle-ids", "list", "--paginate", "--output", "json",
    ], {});
  });

  it("creates bundle ids with uppercase IOS", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })
      .mockResolvedValueOnce({ stdout: "{}" });
    const result = await createBundleId("com.example.app", "Example App", executor);
    expect(result.created).toBe(true);
    expect(executor).toHaveBeenLastCalledWith("asc", [
      "bundle-ids", "create", "--name", "Example App", "--identifier", "com.example.app", "--platform", "IOS",
    ], {});
  });
});
