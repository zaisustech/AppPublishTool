import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runCaptureCommand, runPlanCommand, runRenderCommand } from "../../src/cli/commands/screenshots.js";
import {
  runConfigSetScreenshotsOutputDirCommand,
  runConfigSetScreenshotsRawDirCommand,
} from "../../src/cli/commands/config.js";
import { writeAppFacts, APP_FACTS_SCHEMA_VERSION, AppFacts } from "../../src/state/appFacts.js";
import { manifestPath } from "../../src/screenshots/paths.js";
import { readConfig, resolveScreenshotsRawDir } from "../../src/state/config.js";
import { useTempFixture, FIXTURES_ROOT } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function seedProject(headline = "H"): Promise<string> {
  const root = await useTempFixture("capability-fixture");
  cleanupDirs.push(root);

  const facts: AppFacts = {
    schemaVersion: APP_FACTS_SCHEMA_VERSION,
    project: { type: "expo", name: "Render Output Test" },
    platforms: {},
    capabilities: [
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ],
    privacy: {},
    analysis: { understandingScore: 80 },
    blockers: [],
    conflicts: [],
    storeResources: [],
  };
  await writeAppFacts(root, facts);

  const rawDir = resolveScreenshotsRawDir(root, await readConfig(root));
  await fs.mkdir(rawDir, { recursive: true });
  await fs.copyFile(path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png"), path.join(rawDir, "home.png"));

  const draft = {
    template: "bold-hero",
    screens: [{ source: "home.png", feature: "camera", headline, subheadline: "S" }],
  };
  await fs.mkdir(path.dirname(manifestPath(root)), { recursive: true });
  await fs.writeFile(manifestPath(root), JSON.stringify(draft), "utf8");

  await runCaptureCommand(root, []);
  await runPlanCommand(root);
  return root;
}

describe("screenshots render CLI: raw + output directories", () => {
  it(
    "raw dir defaults to a root-level screenshots-raw/ directory, outside .publisher/",
    async () => {
      const root = await seedProject();
      const rawDir = resolveScreenshotsRawDir(root, await readConfig(root));
      expect(rawDir).toBe(path.join(root, "screenshots-raw"));
      await expect(fs.stat(path.join(rawDir, "home.png"))).resolves.toBeTruthy();
    },
    30_000
  );

  it(
    "output defaults to a flat, root-level screenshots-preview/ directory — no per-template subfolder",
    async () => {
      const root = await seedProject();
      const exitCode = await runRenderCommand(root);
      expect(exitCode).toBe(0);

      const defaultDir = path.join(root, "screenshots-preview");
      const files = await fs.readdir(defaultDir);
      expect(files).toEqual(["h-1.png"]);

      // and definitely not nested under .publisher/
      await expect(fs.access(path.join(root, ".publisher", "screenshots", "rendered"))).rejects.toThrow();
    },
    30_000
  );

  it(
    "respects a persisted config.json screenshotsOutputDir",
    async () => {
      const root = await seedProject();
      await runConfigSetScreenshotsOutputDirCommand(root, "my-store-assets");

      const exitCode = await runRenderCommand(root);
      expect(exitCode).toBe(0);

      const files = await fs.readdir(path.join(root, "my-store-assets"));
      expect(files).toEqual(["h-1.png"]);
    },
    30_000
  );

  it(
    "a one-off --output-dir override wins over the persisted config, without persisting itself",
    async () => {
      const root = await seedProject();
      await runConfigSetScreenshotsOutputDirCommand(root, "configured-dir");

      const exitCode = await runRenderCommand(root, "one-off-dir");
      expect(exitCode).toBe(0);

      const overrideFiles = await fs.readdir(path.join(root, "one-off-dir"));
      expect(overrideFiles.length).toBeGreaterThan(0);
      await expect(fs.access(path.join(root, "configured-dir"))).rejects.toThrow();

      // config.json itself is untouched by the one-off override.
      const configRaw = await fs.readFile(path.join(root, ".publisher", "config.json"), "utf8");
      expect(JSON.parse(configRaw).screenshotsOutputDir).toBe("configured-dir");
    },
    30_000
  );

  it(
    "a persisted screenshotsRawDir is honored by capture/plan/render together",
    async () => {
      const root = await useTempFixture("capability-fixture");
      cleanupDirs.push(root);
      await writeAppFacts(root, {
        schemaVersion: APP_FACTS_SCHEMA_VERSION,
        project: { type: "expo", name: "Raw Dir Test" },
        platforms: {},
        capabilities: [
          { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
        ],
        privacy: {},
        analysis: { understandingScore: 80 },
        blockers: [],
        conflicts: [],
        storeResources: [],
      });

      await runConfigSetScreenshotsRawDirCommand(root, "my-raw-shots");
      const customRawDir = path.join(root, "my-raw-shots");
      await fs.mkdir(customRawDir, { recursive: true });
      await fs.copyFile(path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png"), path.join(customRawDir, "home.png"));

      const draft = {
        template: "bold-hero",
        screens: [{ source: "home.png", feature: "camera", headline: "Custom Raw", subheadline: "S" }],
      };
      await fs.mkdir(path.dirname(manifestPath(root)), { recursive: true });
      await fs.writeFile(manifestPath(root), JSON.stringify(draft), "utf8");

      await runCaptureCommand(root, []);
      const planExit = await runPlanCommand(root);
      expect(planExit).toBe(0);

      const renderExit = await runRenderCommand(root);
      expect(renderExit).toBe(0);

      const files = await fs.readdir(path.join(root, "screenshots-preview"));
      expect(files).toEqual(["custom-raw-1.png"]);
    },
    30_000
  );

  it(
    "removes a stale output file left over from a previous render when the manifest changes",
    async () => {
      const root = await seedProject("First Headline");
      await runRenderCommand(root);
      const outputDir = path.join(root, "screenshots-preview");
      expect(await fs.readdir(outputDir)).toEqual(["first-headline-1.png"]);

      // Change the headline and re-plan/re-render — the old file must not linger.
      const draft = {
        template: "bold-hero",
        screens: [{ source: "home.png", feature: "camera", headline: "Second Headline", subheadline: "S" }],
      };
      await fs.writeFile(manifestPath(root), JSON.stringify(draft), "utf8");
      await runPlanCommand(root);
      await runRenderCommand(root);

      expect(await fs.readdir(outputDir)).toEqual(["second-headline-1.png"]);
    },
    30_000
  );
});
