import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { checkGpcToolAvailable } from "../../../src/integrations/gpc/toolCheck.js";
import { checkGpcAuth } from "../../../src/integrations/gpc/auth.js";
import { findGpcApp } from "../../../src/integrations/gpc/apps.js";

describe("GPC tool check", () => {
  it("reports unable_to_run when gpc binary is not found", async () => {
    const err = new Error("not found") as NodeJS.ErrnoException;
    err.code = "ENOENT";
    const executor = vi.fn().mockRejectedValue(err);

    const result = await checkGpcToolAvailable(executor);
    expect(result.available).toBe(false);
    expect(result.reason).toContain("not found on PATH");
  });

  it("reports available when gpc binary exists", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "1.0.0\n" });

    const result = await checkGpcToolAvailable(executor);
    expect(result.available).toBe(true);
  });

  it("reports available even when gpc errors (e.g. missing args)", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("missing required arg"));

    const result = await checkGpcToolAvailable(executor);
    expect(result.available).toBe(true);
  });
});

describe("GPC auth check", () => {
  const cleanupDirs: string[] = [];
  afterEach(async () => {
    await Promise.all(cleanupDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
  });

  async function writeFakeKey(shape: Record<string, unknown>): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "gpc-key-"));
    cleanupDirs.push(dir);
    const file = path.join(dir, "key.json");
    await fs.writeFile(file, JSON.stringify(shape));
    return file;
  }

  it("reports not authenticated when no service-account path is configured", async () => {
    const executor = vi.fn();
    const result = await checkGpcAuth(executor);
    expect(result.authenticated).toBe(false);
    expect(result.detail).toContain("No service-account key");
    expect(executor).not.toHaveBeenCalled();
  });

  // gpc has no package-independent "auth check" command — every real read
  // operation requires a known app package (see gpc's own README quickstart).
  describe("with a known package name (live check via `gpc apps details`)", () => {
    it("reports authenticated when gpc accepts the credential", async () => {
      const executor = vi.fn().mockResolvedValue({ stdout: "" });
      const result = await checkGpcAuth(executor, "/path/to/key.json", "com.example.app");
      expect(result.authenticated).toBe(true);
      const call = executor.mock.calls[0];
      expect(call[1]).toEqual(["apps", "details", "--app", "com.example.app", "--service-account", "/path/to/key.json"]);
    });

    it("reports not authenticated when gpc rejects the credential", async () => {
      const err = new Error("permission denied");
      const executor = vi.fn().mockRejectedValue(err);
      const result = await checkGpcAuth(executor, "/path/to/key.json", "com.example.app");
      expect(result.authenticated).toBe(false);
    });

    it("reports not authenticated when the key file is missing", async () => {
      const err = new Error("file not found ENOENT");
      const executor = vi.fn().mockRejectedValue(err);
      const result = await checkGpcAuth(executor, "/nonexistent/key.json", "com.example.app");
      expect(result.authenticated).toBe(false);
      expect(result.detail).toContain("not found");
    });
  });

  // No package name known yet — falls back to local validation of the key
  // file's shape, since there is no live check possible without a package.
  describe("without a package name (local key-file validation)", () => {
    it("reports authenticated when the key file looks like a valid service account", async () => {
      const keyPath = await writeFakeKey({
        type: "service_account",
        client_email: "svc@example.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n",
      });
      const executor = vi.fn();
      const result = await checkGpcAuth(executor, keyPath);
      expect(result.authenticated).toBe(true);
      expect(executor).not.toHaveBeenCalled();
    });

    it("reports not authenticated when the key file is missing required fields", async () => {
      const keyPath = await writeFakeKey({ type: "service_account" });
      const result = await checkGpcAuth(vi.fn(), keyPath);
      expect(result.authenticated).toBe(false);
      expect(result.detail).toContain("missing required fields");
    });

    it("reports not authenticated when the key file does not exist", async () => {
      const result = await checkGpcAuth(vi.fn(), "/nonexistent/key.json");
      expect(result.authenticated).toBe(false);
      expect(result.detail).toContain("not found");
    });

    it("reports not authenticated when the key file is not valid JSON", async () => {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), "gpc-key-"));
      cleanupDirs.push(dir);
      const file = path.join(dir, "key.json");
      await fs.writeFile(file, "not json");
      const result = await checkGpcAuth(vi.fn(), file);
      expect(result.authenticated).toBe(false);
      expect(result.detail).toContain("not valid JSON");
    });
  });
});

describe("GPC findApp", () => {
  it("finds an existing app by package name", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ title: "My App", packageName: "com.example.app" }),
    });
    const result = await findGpcApp("com.example.app", "VERIFIED", executor);
    expect(result.found).toBe(true);
    expect(result.appName).toBe("My App");
  });

  it("reports not found when app does not exist", async () => {
    const err = new Error("NOT_FOUND: app does not exist");
    const executor = vi.fn().mockRejectedValue(err);
    const result = await findGpcApp("com.unknown.app", "VERIFIED", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("manual Play Console step");
  });

  it("refuses to run when fact status is not VERIFIED", async () => {
    const executor = vi.fn();
    const result = await findGpcApp("com.example.app", "UNKNOWN", executor);
    expect(result.found).toBe(false);
    expect(result.refusal).toContain("UNKNOWN");
    expect(executor).not.toHaveBeenCalled();
  });

  it("passes service-account path to gpc", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ title: "My App" }),
    });
    await findGpcApp("com.example.app", "VERIFIED", executor, "/path/to/key.json");
    const callArgs = executor.mock.calls[0][1];
    expect(callArgs).toContain("--service-account");
    expect(callArgs).toContain("/path/to/key.json");
  });

  it("exposes no list/enumerate apps operation", async () => {
    // Verify the public API only has findApp, no listApps
    const gpcApps = await import("../../../src/integrations/gpc/apps.js");
    expect(typeof gpcApps.findGpcApp).toBe("function");
    // No listApps or enumerateApps export
    expect("listApps" in gpcApps).toBe(false);
    expect("enumerateApps" in gpcApps).toBe(false);
  });
});
