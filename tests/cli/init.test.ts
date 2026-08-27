import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { runInitCommand } from "../../src/cli/commands/init.js";
import { draftManifestPath, rawScreenshotsDir } from "../../src/screenshots/paths.js";
import { appFactsPath } from "../../src/state/appFacts.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("zapp init", () => {
  it("runs discovery, creates the raw-screenshots dir, and scaffolds a draft manifest from evidenced capabilities", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const exitCode = await runInitCommand(root);

    await expect(fs.stat(appFactsPath(root))).resolves.toBeTruthy();
    await expect(fs.stat(rawScreenshotsDir(root))).resolves.toBeTruthy();

    const draft = JSON.parse(await fs.readFile(draftManifestPath(root), "utf8"));
    expect(draft.template).toBeTruthy();
    // capability-fixture has evidenced capabilities (revenuecat, camera), so the
    // scaffold should produce at least one placeholder screen for them.
    expect(draft.screens.length).toBeGreaterThan(0);
    for (const screen of draft.screens) {
      expect(screen.source).toMatch(/^TODO-/);
      expect(screen.headline).toMatch(/^TODO:/);
    }

    // capability-fixture has both ios/android identifiers configured via app.json,
    // so init should not report a blocker or a non-zero exit code here.
    expect(exitCode).toBe(0);
  });

  it("never overwrites an existing draft manifest on a second run", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    await runInitCommand(root);
    const draftPath = draftManifestPath(root);
    const original = await fs.readFile(draftPath, "utf8");

    // Simulate the user having already filled in real content.
    const edited = original.replace(/TODO-/g, "real-screenshot-");
    await fs.writeFile(draftPath, edited, "utf8");

    await runInitCommand(root);
    const afterSecondRun = await fs.readFile(draftPath, "utf8");
    expect(afterSecondRun).toBe(edited);
  });
});
