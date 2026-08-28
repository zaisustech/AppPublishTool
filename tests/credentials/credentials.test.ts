import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  writeCredentials,
  readCredentials,
  writeIosAuthMarker,
  readIosAuthMarker,
  getAndroidServiceAccountPath,
  isCredentialsOutsideRepo,
} from "../../src/credentials/store.js";

describe("credential store", () => {
  const cleanupDirs: string[] = [];
  // These tests exercise ~/.zapp/credentials.json — point ZAPP_HOME_DIR at a
  // throwaway temp dir for every test so they never touch the real
  // developer machine's home directory or an actual stored credential.
  let fakeHomeDir: string;
  const originalZappHomeDir = process.env.ZAPP_HOME_DIR;

  beforeEach(async () => {
    fakeHomeDir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-home-"));
    cleanupDirs.push(fakeHomeDir);
    process.env.ZAPP_HOME_DIR = fakeHomeDir;
  });

  afterEach(async () => {
    if (originalZappHomeDir === undefined) {
      delete process.env.ZAPP_HOME_DIR;
    } else {
      process.env.ZAPP_HOME_DIR = originalZappHomeDir;
    }
    await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
  });

  it("writes and reads credentials to ~/.zapp/credentials.json", async () => {
    const store = { android: { serviceAccountPath: "/path/to/key.json" } };
    await writeCredentials(store);
    const read = await readCredentials();
    expect(read).toEqual(store);
  });

  it("creates ~/.zapp/ directory if it does not exist", async () => {
    const zappDir = path.join(fakeHomeDir, ".zapp");
    await writeCredentials({ android: { serviceAccountPath: "/test" } });
    const stat = await fs.stat(zappDir);
    expect(stat.isDirectory()).toBe(true);
  });

  it("writes iOS auth marker to .publisher/ios-auth.json", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-test-"));
    cleanupDirs.push(root);
    const marker = { lastVerified: "2026-01-01T00:00:00.000Z" };
    await writeIosAuthMarker(root, marker);
    const read = await readIosAuthMarker(root);
    expect(read).toEqual(marker);
  });

  it("returns null when iOS auth marker does not exist", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-test-"));
    cleanupDirs.push(root);
    const read = await readIosAuthMarker(root);
    expect(read).toBeNull();
  });

  it("returns null when credentials file does not exist", async () => {
    const read = await readCredentials();
    expect(read).toBeNull();
  });

  it("credentials file is created outside any git-tracked directory", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-test-"));
    cleanupDirs.push(root);
    const isOutside = await isCredentialsOutsideRepo(root);
    expect(isOutside).toBe(true);
  });

  it("credential file contains only a path string, no key material", async () => {
    await writeCredentials({
      android: { serviceAccountPath: "/path/to/service-account.json" },
    });
    const raw = await fs.readFile(path.join(fakeHomeDir, ".zapp", "credentials.json"), "utf8");
    expect(raw).toContain("/path/to/service-account.json");
    // Should not contain any actual key material patterns
    expect(raw).not.toContain("private_key");
    expect(raw).not.toContain("-----BEGIN");
  });
});
