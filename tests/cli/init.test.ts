import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { runInitCommand } from "../../src/cli/commands/init.js";
import { manifestPath } from "../../src/screenshots/paths.js";
import { appFactsPath } from "../../src/state/appFacts.js";
import { readConfig, resolveScreenshotsRawDir } from "../../src/state/config.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("zapp init", () => {
  it("runs discovery, creates the raw-screenshots dir, and scaffolds a manifest from evidenced capabilities", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const exitCode = await runInitCommand(root);

    await expect(fs.stat(appFactsPath(root))).resolves.toBeTruthy();
    const rawDir = resolveScreenshotsRawDir(root, await readConfig(root));
    await expect(fs.stat(rawDir)).resolves.toBeTruthy();
    // The raw dir must live outside .publisher/ — only JSON state belongs there.
    expect(rawDir.startsWith(root)).toBe(true);
    expect(rawDir).not.toContain(".publisher");

    const manifest = JSON.parse(await fs.readFile(manifestPath(root), "utf8"));
    expect(manifest.template).toBeTruthy();
    // capability-fixture has evidenced capabilities (revenuecat, camera), so the
    // scaffold should produce at least one placeholder screen for them.
    expect(manifest.screens.length).toBeGreaterThan(0);
    for (const screen of manifest.screens) {
      expect(screen.source).toMatch(/^TODO-/);
      expect(screen.headline).toMatch(/^TODO:/);
    }

    // capability-fixture has both ios/android identifiers configured via app.json,
    // so init should not report a blocker or a non-zero exit code here.
    expect(exitCode).toBe(0);
  });

  it("never overwrites an existing manifest on a second run", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    await runInitCommand(root);
    const file = manifestPath(root);
    const original = await fs.readFile(file, "utf8");

    // Simulate the user having already filled in real content.
    const edited = original.replace(/TODO-/g, "real-screenshot-");
    await fs.writeFile(file, edited, "utf8");

    await runInitCommand(root);
    const afterSecondRun = await fs.readFile(file, "utf8");
    expect(afterSecondRun).toBe(edited);
  });
});
