import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { renderManifest, RenderTelemetry } from "../../src/screenshots/renderer/index.js";
import { validateScreenshots } from "../../src/screenshots/validation.js";
import { ScreenshotManifest } from "../../src/screenshots/types.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

const RAW_SCREENSHOT = path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png");

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempOutputDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-validate-"));
  cleanupDirs.push(dir);
  return dir;
}

describe("validateScreenshots", () => {
  it(
    "passes a correctly rendered set with matching count and dimensions",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "bold-hero",
        screens: [
          { source: "home.png", feature: "camera", headline: "Snap it", subheadline: "In one tap." },
        ],
      };

      const outcome = await renderManifest({
        manifest,
        outputDir,
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      const report = await validateScreenshots({
        manifest,
        rendered: outcome.rendered,
      });

      expect(report.valid).toBe(true);
      expect(report.countMatches).toBe(true);
      expect(report.files.every((f) => f.errors.length === 0)).toBe(true);
    },
    30_000
  );

  it("fails when a required file does not exist", async () => {
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "home.png", feature: "camera", headline: "H", subheadline: "S" }],
    };
    const fakeTelemetry: RenderTelemetry[] = [
      { screen: manifest.screens[0], templateId: "bold-hero", outputPath: "/nonexistent/output.png", textOverflow: false },
    ];

    const report = await validateScreenshots({
      manifest,
      rendered: fakeTelemetry,
    });

    expect(report.valid).toBe(false);
    expect(report.files[0].exists).toBe(false);
    expect(report.files[0].errors).toContain("file does not exist");
  });

  it("fails when rendered dimensions don't match the required target platform/device size", async () => {
    const outputDir = await tempOutputDir();
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "home.png", feature: "camera", headline: "H", subheadline: "S" }],
    };
    const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });

    // The file is a real 1290x2796 bold-hero render; claim it was rendered with
    // hero-phone (430x932) instead, simulating a dimensions/template mismatch.
    const mismatchedTelemetry: RenderTelemetry[] = [
      { ...outcome.rendered[0], templateId: "hero-phone" },
    ];

    const report = await validateScreenshots({
      manifest,
      rendered: mismatchedTelemetry,
    });

    expect(report.valid).toBe(false);
    expect(report.files[0].dimensionsMatch).toBe(false);
    expect(report.files[0].errors.some((e) => e.includes("dimensions"))).toBe(true);
  }, 30_000);

  it("reports a blocking shortfall when the rendered count is less than the manifest expects", async () => {
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [
        { source: "home.png", feature: "camera", headline: "H1", subheadline: "S1" },
        { source: "second.png", feature: "camera", headline: "H2", subheadline: "S2" },
      ],
    };

    const report = await validateScreenshots({
      manifest,
      rendered: [], // simulate only one (of two) screens having rendered — none here for a clean shortfall
    });

    expect(report.expectedCount).toBe(2);
    expect(report.actualCount).toBe(0);
    expect(report.countMatches).toBe(false);
    expect(report.valid).toBe(false);
  });

  it("flags text overflow as a blocking validation failure, not a warning", async () => {
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "home.png", feature: "camera", headline: "H", subheadline: "S" }],
    };
    const fakeTelemetry: RenderTelemetry[] = [
      {
        screen: manifest.screens[0],
        templateId: "bold-hero",
        outputPath: path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png"),
        textOverflow: true,
      },
    ];

    const report = await validateScreenshots({
      manifest,
      rendered: fakeTelemetry,
    });

    expect(report.files[0].textOverflow).toBe(true);
    expect(report.files[0].errors).toContain("text overflow detected in rendered copy");
    expect(report.valid).toBe(false);
  });

  it(
    "warns (but does not invalidate) a screen whose source was upscaled a lot to fill its slot",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "bold-hero",
        screens: [{ source: "home.png", feature: "camera", headline: "Snap it", subheadline: "In one tap." }],
      };
      const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });

      const upscaledTelemetry: RenderTelemetry[] = [{ ...outcome.rendered[0], sourceUpscaleFactor: 2.5 }];

      const report = await validateScreenshots({ manifest, rendered: upscaledTelemetry });

      expect(report.valid).toBe(true);
      expect(report.files[0].errors).toEqual([]);
      expect(report.files[0].warnings.some((w) => w.includes("scaled up 2.5x"))).toBe(true);
    },
    30_000
  );

  it(
    "detects real text overflow produced by deliberately overlong copy at render time",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "bold-hero",
        screens: [
          {
            source: "home.png",
            feature: "camera",
            headline: "This headline is absurdly long ".repeat(20),
            subheadline: "S",
          },
        ],
      };

      const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });
      expect(outcome.rendered[0].textOverflow).toBe(true);
    },
    30_000
  );
});
