import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { captureScreenshots } from "../../src/screenshots/capture.js";
import { planScreenshots } from "../../src/screenshots/planning.js";
import { renderManifest } from "../../src/screenshots/renderer/index.js";
import { validateScreenshots } from "../../src/screenshots/validation.js";
import { validateManifestSchema } from "../../src/screenshots/manifestValidation.js";
import { findTemplate, ScreenshotManifest } from "../../src/screenshots/types.js";
import { AppFacts } from "../../src/state/appFacts.js";
import { useTempFixture, FIXTURES_ROOT } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function makeAppFacts(): AppFacts {
  return {
    schemaVersion: 1,
    project: { type: "expo", name: "E2E Screenshots App" },
    platforms: {},
    capabilities: [
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ],
    privacy: {},
    analysis: { understandingScore: 90 },
    blockers: [],
    conflicts: [],
    storeResources: [],
  };
}

// A "real app's screenshots" here is a self-contained fixture PNG driven through
// the actual capture -> plan -> render -> validate pipeline end to end, for both
// templates, exactly the way the CLI commands (capture/plan/render/validate) wire
// them together.
describe("screenshot pipeline end-to-end: capture -> plan -> render -> validate", () => {
  it.each([
    ["bold-hero"] as const,
    ["clean-minimal"] as const,
  ])(
    "produces a fully validated PNG set for the %s template",
    async (templateId) => {
      const root = await useTempFixture("capability-fixture");
      cleanupDirs.push(root);

      const rawDir = path.join(root, "raw");
      await fs.mkdir(rawDir, { recursive: true });
      await fs.copyFile(
        path.join(FIXTURES_ROOT, "screenshots", "raw", "home.png"),
        path.join(rawDir, "home.png")
      );

      // 1. capture — recognizes the already-provided raw screenshot.
      const captureResult = await captureScreenshots({ rawDir, requestedScreens: [], trySimulator: false, tryEmulator: false });
      expect(captureResult.gaps).toEqual([]);
      const capturedFiles = captureResult.captured.map((c) => c.name);

      // 2. plan — validates an AI-authored draft against captured files + app facts.
      const draft: ScreenshotManifest = {
        template: templateId,
        screens: [
          { source: "home.png", feature: "camera", headline: "See it clearly", subheadline: "Right from your camera." },
        ],
      };
      const { manifest, rejected } = planScreenshots({ draftManifest: draft, capturedFiles, appFacts: makeAppFacts() });
      expect(rejected).toEqual([]);
      const schemaResult = await validateManifestSchema(manifest);
      expect(schemaResult.valid).toBe(true);

      // 3. render — manifest -> template -> PNG via Playwright.
      const outputDir = path.join(root, "rendered", templateId);
      const outcome = await renderManifest({
        manifest,
        outputDir,
        resolveScreenshotPath: (source) => path.join(rawDir, source),
      });
      expect(outcome.errors).toEqual([]);
      expect(outcome.rendered).toHaveLength(1);

      // 4. validate — the rendered set must pass every check.
      const template = findTemplate(templateId)!;
      const report = await validateScreenshots({
        manifest,
        rendered: outcome.rendered,
        requiredDimensions: { width: template.canvasWidth, height: template.canvasHeight },
      });

      expect(report.valid).toBe(true);
      expect(report.countMatches).toBe(true);
    },
    30_000
  );

  it("this pipeline never performs a store upload or ASC/GPC/EAS network call", async () => {
    // The pipeline's only I/O is: local filesystem (raw screenshots, manifest,
    // rendered PNGs) and a local headless Chromium instance driven by Playwright.
    // No module in src/screenshots/* imports fetch/http/https or any ASC/GPC/EAS
    // client — there is none in this change (see design.md non-goals) — so this
    // is verified structurally rather than by intercepting a real network call.
    const screenshotsSrcDir = path.join(FIXTURES_ROOT, "..", "..", "src", "screenshots");
    const files: string[] = [];
    async function walk(dir: string) {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else if (entry.name.endsWith(".ts")) files.push(full);
      }
    }
    await walk(screenshotsSrcDir);

    for (const file of files) {
      const content = await fs.readFile(file, "utf8");
      expect(content).not.toMatch(/\bfetch\(|https?:\/\//);
      expect(content.toLowerCase()).not.toMatch(/appstoreconnect|play\.google\.com\/api|googleapis\.com/);
    }
  });
});
