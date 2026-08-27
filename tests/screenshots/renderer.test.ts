import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { renderManifest } from "../../src/screenshots/renderer/index.js";
import { readPngInfo } from "../../src/screenshots/pngInfo.js";
import { ScreenshotManifest } from "../../src/screenshots/types.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

const RAW_SCREENSHOT = path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png");

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempOutputDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-render-"));
  cleanupDirs.push(dir);
  return dir;
}

function manifestFor(template: string): ScreenshotManifest {
  return {
    template,
    screens: [
      {
        source: "home.png",
        feature: "camera",
        headline: "Capture the moment",
        subheadline: "Right from your camera, every time.",
        badge: "NEW",
      },
    ],
  };
}

describe("renderManifest", () => {
  it(
    "produces one PNG per manifest screen for the bold-hero template",
    async () => {
      const outputDir = await tempOutputDir();
      const outcome = await renderManifest({
        manifest: manifestFor("bold-hero"),
        outputDir,
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered).toHaveLength(1);

      const info = await readPngInfo(outcome.rendered[0].outputPath);
      expect(info.isPng).toBe(true);
      expect(info.width).toBe(1290);
      expect(info.height).toBe(2796);
    },
    30_000
  );

  it(
    "produces one PNG per manifest screen for the clean-minimal template",
    async () => {
      const outputDir = await tempOutputDir();
      const outcome = await renderManifest({
        manifest: manifestFor("clean-minimal"),
        outputDir,
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered).toHaveLength(1);

      const info = await readPngInfo(outcome.rendered[0].outputPath);
      expect(info.isPng).toBe(true);
      expect(info.width).toBe(1290);
      expect(info.height).toBe(2796);
    },
    30_000
  );

  it(
    "clean-minimal's optional fields (bezelRotation etc.) change output; bold-hero safely ignores them",
    async () => {
      const outputDir = await tempOutputDir();
      const plainManifest = manifestFor("clean-minimal");
      const rotatedManifest: ScreenshotManifest = {
        template: "clean-minimal",
        screens: [{ ...plainManifest.screens[0], bezelRotation: 12 }],
      };

      const plainOutcome = await renderManifest({
        manifest: plainManifest,
        outputDir: path.join(outputDir, "plain"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });
      const rotatedOutcome = await renderManifest({
        manifest: rotatedManifest,
        outputDir: path.join(outputDir, "rotated"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      const plainBytes = await fs.readFile(plainOutcome.rendered[0].outputPath);
      const rotatedBytes = await fs.readFile(rotatedOutcome.rendered[0].outputPath);
      expect(Buffer.compare(plainBytes, rotatedBytes)).not.toBe(0);

      // bold-hero has no bezelRotation support at all — passing it must not error or change dimensions.
      const boldHeroOutcome = await renderManifest({
        manifest: { template: "bold-hero", screens: [{ ...plainManifest.screens[0], bezelRotation: 12 }] },
        outputDir: path.join(outputDir, "bold-hero-with-rotation"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });
      expect(boldHeroOutcome.errors).toEqual([]);
      const info = await readPngInfo(boldHeroOutcome.rendered[0].outputPath);
      expect(info.width).toBe(1290);
      expect(info.height).toBe(2796);
    },
    30_000
  );

  it(
    "bold-hero supports showStatusBar (hides its synthetic status bar for real screenshots that already have one)",
    async () => {
      const outputDir = await tempOutputDir();
      const plainManifest = manifestFor("bold-hero");
      const hiddenManifest: ScreenshotManifest = {
        template: "bold-hero",
        screens: [{ ...plainManifest.screens[0], showStatusBar: false }],
      };

      const plainOutcome = await renderManifest({
        manifest: plainManifest,
        outputDir: path.join(outputDir, "plain"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });
      const hiddenOutcome = await renderManifest({
        manifest: hiddenManifest,
        outputDir: path.join(outputDir, "hidden"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      expect(hiddenOutcome.errors).toEqual([]);
      const plainBytes = await fs.readFile(plainOutcome.rendered[0].outputPath);
      const hiddenBytes = await fs.readFile(hiddenOutcome.rendered[0].outputPath);
      expect(Buffer.compare(plainBytes, hiddenBytes)).not.toBe(0);

      const info = await readPngInfo(hiddenOutcome.rendered[0].outputPath);
      expect(info.width).toBe(1290);
      expect(info.height).toBe(2796);
    },
    30_000
  );

  it(
    "re-rendering an unchanged manifest against unchanged inputs produces equivalent PNG output",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest = manifestFor("bold-hero");

      const first = await renderManifest({
        manifest,
        outputDir: path.join(outputDir, "first"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });
      const second = await renderManifest({
        manifest,
        outputDir: path.join(outputDir, "second"),
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      const firstBytes = await fs.readFile(first.rendered[0].outputPath);
      const secondBytes = await fs.readFile(second.rendered[0].outputPath);
      expect(Buffer.compare(firstBytes, secondBytes)).toBe(0);
    },
    30_000
  );

  it(
    "reports a clear error (not a fabricated placeholder) when a manifest's screenshot file is missing",
    async () => {
      const outputDir = await tempOutputDir();
      const outcome = await renderManifest({
        manifest: manifestFor("bold-hero"),
        outputDir,
        resolveScreenshotPath: () => path.join(outputDir, "does-not-exist.png"),
      });

      expect(outcome.rendered).toEqual([]);
      expect(outcome.errors).toHaveLength(1);
      expect(outcome.errors[0].message).toContain("screenshot not found");

      const files = await fs.readdir(outputDir).catch(() => []);
      expect(files.filter((f) => f.endsWith(".png"))).toEqual([]);
    },
    30_000
  );

  it(
    "a manifest can mix templates: each screen resolves its own override, falling back to the manifest default",
    async () => {
      const outputDir = await tempOutputDir();
      const manifest: ScreenshotManifest = {
        template: "bold-hero",
        screens: [
          { source: "home.png", feature: "camera", headline: "Default template", subheadline: "Uses bold-hero" },
          {
            source: "home.png",
            template: "clean-minimal",
            feature: "camera",
            headline: "Overridden template",
            subheadline: "Uses clean-minimal",
          },
          {
            source: "home.png",
            template: "hero-phone",
            feature: "camera",
            headline: "Third template",
            subheadline: "Uses hero-phone",
          },
        ],
      };

      const outcome = await renderManifest({
        manifest,
        outputDir,
        resolveScreenshotPath: () => RAW_SCREENSHOT,
      });

      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered.map((r) => r.templateId)).toEqual(["bold-hero", "clean-minimal", "hero-phone"]);

      const boldHeroInfo = await readPngInfo(outcome.rendered[0].outputPath);
      const cleanMinimalInfo = await readPngInfo(outcome.rendered[1].outputPath);
      const heroPhoneInfo = await readPngInfo(outcome.rendered[2].outputPath);

      expect(boldHeroInfo).toMatchObject({ width: 1290, height: 2796 });
      expect(cleanMinimalInfo).toMatchObject({ width: 1290, height: 2796 });
      expect(heroPhoneInfo).toMatchObject({ width: 430, height: 932 });

      // Output is flat — every screen's PNG lands directly in outputDir, named
      // from its own headline, not grouped into a per-template subfolder.
      for (const r of outcome.rendered) {
        expect(path.dirname(r.outputPath)).toBe(outputDir);
      }
      expect(outcome.rendered.map((r) => path.basename(r.outputPath))).toEqual([
        "default-template-1.png",
        "overridden-template-2.png",
        "third-template-3.png",
      ]);
    },
    30_000
  );

  it(
    "gradientColors changes rendered output for every template",
    async () => {
      const outputDir = await tempOutputDir();
      for (const template of ["bold-hero", "clean-minimal", "hero-phone", "two-phones"]) {
        const plainManifest = manifestFor(template);
        const gradientManifest: ScreenshotManifest = {
          template,
          screens: [{ ...plainManifest.screens[0], gradientColors: ["#ff0000", "#0000ff"] }],
        };

        const plainOutcome = await renderManifest({
          manifest: plainManifest,
          outputDir: path.join(outputDir, `${template}-plain`),
          resolveScreenshotPath: () => RAW_SCREENSHOT,
        });
        const gradientOutcome = await renderManifest({
          manifest: gradientManifest,
          outputDir: path.join(outputDir, `${template}-gradient`),
          resolveScreenshotPath: () => RAW_SCREENSHOT,
        });

        expect(gradientOutcome.errors).toEqual([]);
        const plainBytes = await fs.readFile(plainOutcome.rendered[0].outputPath);
        const gradientBytes = await fs.readFile(gradientOutcome.rendered[0].outputPath);
        expect(Buffer.compare(plainBytes, gradientBytes)).not.toBe(0);
      }
    },
    60_000
  );

  it(
    "measures sourceUpscaleFactor when a low-resolution source is scaled up to fill its slot",
    async () => {
      const outputDir = await tempOutputDir();
      const outcome = await renderManifest({
        manifest: manifestFor("bold-hero"),
        outputDir,
        resolveScreenshotPath: () => RAW_SCREENSHOT, // home.png is 320x640 — smaller than bold-hero's slot
      });

      expect(outcome.rendered[0].sourceUpscaleFactor).toBeGreaterThan(1);
    },
    30_000
  );

  it("reports an error (not a crash) for a screen naming an unknown template", async () => {
    const outputDir = await tempOutputDir();
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [
        { source: "home.png", template: "does-not-exist", feature: "camera", headline: "H", subheadline: "S" },
      ],
    };

    const outcome = await renderManifest({ manifest, outputDir, resolveScreenshotPath: () => RAW_SCREENSHOT });

    expect(outcome.rendered).toEqual([]);
    expect(outcome.errors).toHaveLength(1);
    expect(outcome.errors[0].message).toContain("does-not-exist");
  });
});
