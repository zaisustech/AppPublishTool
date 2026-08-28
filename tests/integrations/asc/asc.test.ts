import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

  it("reports unable_to_run when asc binary is not found on macOS", async () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const err = new Error("not found") as NodeJS.ErrnoException;
    err.code = "ENOENT";
    const executor = vi.fn().mockRejectedValue(err);

    const result = await checkAscToolAvailable(executor);
    expect(result.available).toBe(false);
    expect(result.reason).toContain("not found on PATH");
  });

  it("reports available when asc binary exists on macOS", async () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const executor = vi.fn().mockResolvedValue({ stdout: "1.0.0\n" });

    const result = await checkAscToolAvailable(executor);
    expect(result.available).toBe(true);
  });

  it("reports available even when asc errors (e.g. not authenticated)", async () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    const executor = vi.fn().mockRejectedValue(new Error("not authenticated"));

    const result = await checkAscToolAvailable(executor);
    expect(result.available).toBe(true);
  });
});

describe("ASC auth check", () => {
  it("reports authenticated with account info", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "user@example.com\n" });
    const result = await checkAscAuth(executor);
    expect(result.authenticated).toBe(true);
    expect(result.account).toBe("user@example.com");
  });

  it("reports not authenticated when asc reports no active account", async () => {
    const err = new Error("no active account");
    const executor = vi.fn().mockRejectedValue(err);
    const result = await checkAscAuth(executor);
    expect(result.authenticated).toBe(false);
    expect(result.detail).toContain("not authenticated");
  });

  it("reports not authenticated for other errors", async () => {
    const err = new Error("connection refused");
    const executor = vi.fn().mockRejectedValue(err);
    const result = await checkAscAuth(executor);
    expect(result.authenticated).toBe(false);
  });
});

describe("ASC findApp", () => {
  const ascApps = [
    { bundleId: "com.example.app", name: "Example App" },
    { bundleId: "com.other.app", name: "Other App" },
  ];

  it("finds an existing app by bundle identifier", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(ascApps) });
    const result = await findAscApp("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.appName).toBe("Example App");
  });

  it("reports not found when no match exists", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(ascApps) });
    const result = await findAscApp("com.unknown.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("No ASC app found");
  });

  it("refuses to run when fact status is not VERIFIED", async () => {
    const executor = vi.fn();
    const result = await findAscApp("com.example.app", "INFERRED", executor);
    expect(result.found).toBe(false);
    expect(result.refusal).toContain("INFERRED");
    expect(executor).not.toHaveBeenCalled();
  });

  it("handles JSON parse errors gracefully", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "not json" });
    const result = await findAscApp("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("Failed to query ASC");
  });

  it("returns the real ASC app ID (needed by every downstream ASC call), not just bundle identifier/name", async () => {
    const appsWithId = [{ id: "6746148194", bundleId: "com.example.app", name: "Example App" }];
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(appsWithId) });
    const result = await findAscApp("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.appId).toBe("6746148194");
  });

  it("unwraps the real { data: [...] } envelope asc-cli actually returns", async () => {
    const appsWithId = [{ id: "6746148194", bundleId: "com.example.app", name: "Example App" }];
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ data: appsWithId }) });
    const result = await findAscApp("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.appId).toBe("6746148194");
  });
});

describe("ASC checkBundleId", () => {
  const bundleIds = [
    { identifier: "com.example.app", name: "Example App" },
    { identifier: "com.other.app", name: "Other App" },
  ];

  it("finds an existing bundle ID by identifier", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(bundleIds) });
    const result = await checkBundleId("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.name).toBe("Example App");
    const call = executor.mock.calls[0];
    expect(call[1]).toEqual(["bundle-ids", "list", "--identifier", "com.example.app", "--platform", "ios", "--output", "json"]);
  });

  it("reports not found when no matching bundle ID exists", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(bundleIds) });
    const result = await checkBundleId("com.unknown.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("No bundle ID found");
  });

  it("unwraps the real { data: [...] } envelope asc-cli actually returns", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ data: bundleIds }) });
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

describe("ASC createBundleId", () => {
  it("registers a new bundle ID when none exists yet", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" }) // pre-creation existence guard: not found
      .mockResolvedValueOnce({ stdout: "" }); // bundle-ids create
    const result = await createBundleId("com.example.app", "Example App", executor);
    expect(result.created).toBe(true);
    expect(result.detail).toContain("registered");
    expect(executor).toHaveBeenCalledTimes(2);
    const createCall = executor.mock.calls[1];
    expect(createCall[1]).toEqual([
      "bundle-ids",
      "create",
      "--name",
      "Example App",
      "--identifier",
      "com.example.app",
      "--platform",
      "ios",
    ]);
  });

  it("refuses to create a duplicate when the pre-creation guard finds an existing bundle ID", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([{ identifier: "com.example.app", name: "Example App" }]),
    });
    const result = await createBundleId("com.example.app", "Example App", executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("already exists");
    // Only the guard's list call should have happened — never "bundle-ids create"
    expect(executor).toHaveBeenCalledTimes(1);
  });

  it("reports created: false when the create call itself fails", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" }) // pre-creation guard: not found
      .mockRejectedValueOnce(new Error("permission denied")); // create fails
    const result = await createBundleId("com.example.app", "Example App", executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("Failed to create bundle ID");
  });
});
