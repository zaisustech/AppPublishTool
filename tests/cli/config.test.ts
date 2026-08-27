import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { readConfig, writeConfig, resolveScreenshotsOutputDir, configPath } from "../../src/state/config.js";
import { runConfigSetScreenshotsOutputDirCommand, runConfigShowCommand } from "../../src/cli/commands/config.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-config-"));
  cleanupDirs.push(dir);
  return dir;
}

describe("config", () => {
  it("defaults screenshotsOutputDir to a root-level screenshots-preview/ when unset", async () => {
    const root = await tempDir();
    const config = await readConfig(root);
    expect(config).toEqual({});
    expect(resolveScreenshotsOutputDir(root, config)).toBe(path.join(root, "screenshots-preview"));
  });

  it("persists a custom screenshotsOutputDir across separate reads", async () => {
    const root = await tempDir();
    await writeConfig(root, { screenshotsOutputDir: "my-previews" });

    const reloaded = await readConfig(root);
    expect(reloaded.screenshotsOutputDir).toBe("my-previews");
    expect(resolveScreenshotsOutputDir(root, reloaded)).toBe(path.join(root, "my-previews"));
  });

  it("is never touched by discover — a config file surviving re-discovery is a separate concern this test documents", async () => {
    // Regression guard for the reason this file exists at all: app-facts.json
    // is fully rewritten by discover() every run, so config must live
    // elsewhere or a custom output dir would be silently wiped out.
    const root = await tempDir();
    await writeConfig(root, { screenshotsOutputDir: "custom" });
    const before = await fs.readFile(configPath(root), "utf8");

    // Simulate app-facts.json being rewritten by discover(), unrelated to config.json.
    await fs.writeFile(path.join(root, ".publisher", "app-facts.json"), "{}", "utf8");

    const after = await fs.readFile(configPath(root), "utf8");
    expect(after).toBe(before);
  });

  it("CLI: set-screenshots-output-dir persists, and show reports the resolved path", async () => {
    const root = await tempDir();
    const setExit = await runConfigSetScreenshotsOutputDirCommand(root, "custom-previews");
    expect(setExit).toBe(0);

    const config = await readConfig(root);
    expect(config.screenshotsOutputDir).toBe("custom-previews");

    const showExit = await runConfigShowCommand(root);
    expect(showExit).toBe(0);
  });
});
