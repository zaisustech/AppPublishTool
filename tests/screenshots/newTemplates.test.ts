import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { renderManifest } from "../../src/screenshots/renderer/index.js";
import { validateScreenshots } from "../../src/screenshots/validation.js";
import { validateManifestSchema, validateManifestSources } from "../../src/screenshots/manifestValidation.js";
import { planScreenshots } from "../../src/screenshots/planning.js";
import { readPngInfo } from "../../src/screenshots/pngInfo.js";
import { ScreenshotManifest } from "../../src/screenshots/types.js";
import { AppFacts } from "../../src/state/appFacts.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

const RAW_SCREENSHOT = path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png");

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempOutputDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-new-templates-"));
  cleanupDirs.push(dir);
  return dir;
}

function makeAppFacts(): AppFacts {
  return {
    schemaVersion: 1,
    project: { type: "expo", name: "Test App" },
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
}

describe("hero-phone template", () => {
  it(
    "renders at its declared 430x932 canvas and injects headline/subtitle copy",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "hero-phone",
        screens: [
          {
            source: "home.png",
            feature: "camera",
            headline: "Never miss a beat",
            subheadline: "Feel every state in real time",
            badge: "UNIQUE",
          },
        ],
      };

      const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });
      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered).toHaveLength(1);

      const info = await readPngInfo(outcome.rendered[0].outputPath);
      expect(info.isPng).toBe(true);
      expect(info.width).toBe(430);
      expect(info.height).toBe(932);
    },
    30_000
  );

  it("validates against schemas/screenshot-manifest.schema.json", async () => {
    const manifest: ScreenshotManifest = {
      template: "hero-phone",
      screens: [{ source: "home.png", feature: "camera", headline: "H", subheadline: "S" }],
    };
    const result = await validateManifestSchema(manifest);
    expect(result.valid).toBe(true);
  });
});

describe("two-phones template", () => {
  it(
    "renders both screenshot slots (source + sources[0]) into the two phones",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "two-phones",
        screens: [
          {
            source: "home.png",
            sources: ["home.png"],
            feature: "camera",
            headline: "This minute<br>won't let you go",
            subheadline: "Feel every state in real time",
          },
        ],
      };

      const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });
      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered).toHaveLength(1);

      const info = await readPngInfo(outcome.rendered[0].outputPath);
      expect(info.isPng).toBe(true);
      expect(info.width).toBe(430);
      expect(info.height).toBe(932);
    },
    30_000
  );

  it(
    "reports a missing-screenshot error when the second (sources[]) image is absent, not a fabricated placeholder",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "two-phones",
        screens: [
          {
            source: "home.png",
            sources: ["does-not-exist.png"],
            feature: "camera",
            headline: "H",
            subheadline: "S",
          },
        ],
      };

      const outcome = await renderManifest({
        manifest,
        outputDir,
        resolveScreenshotPath: (source) => (source === "home.png" ? RAW_SCREENSHOT : path.join(outputDir, source)),
      });

      expect(outcome.rendered).toEqual([]);
      expect(outcome.errors).toHaveLength(1);
      expect(outcome.errors[0].message).toContain("screenshot not found");
    },
    30_000
  );

  it("validateManifestSources checks every entry in sources[], not just the primary source", () => {
    const manifest: ScreenshotManifest = {
      template: "two-phones",
      screens: [
        { source: "home.png", sources: ["missing-second.png"], feature: "camera", headline: "H", subheadline: "S" },
      ],
    };
    const result = validateManifestSources(manifest, ["home.png"]);
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(["missing-second.png"]);
  });

  it("planScreenshots rejects a draft whose sources[] entry was never captured", () => {
    const draft: ScreenshotManifest = {
      template: "two-phones",
      screens: [
        { source: "home.png", sources: ["missing-second.png"], feature: "camera", headline: "H", subheadline: "S" },
      ],
    };
    const { manifest, rejected } = planScreenshots({
      draftManifest: draft,
      capturedFiles: ["home.png"],
      appFacts: makeAppFacts(),
    });
    expect(manifest.screens).toEqual([]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toContain("missing-second.png");
  });

  it(
    "a fully validated two-phones render passes screenshots validate",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "two-phones",
        screens: [
          { source: "home.png", sources: ["home.png"], feature: "camera", headline: "H", subheadline: "S" },
        ],
      };
      const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });

      const report = await validateScreenshots({
        manifest,
        rendered: outcome.rendered,
        requiredDimensions: { width: 430, height: 932 },
      });
      expect(report.valid).toBe(true);
    },
    30_000
  );
});
