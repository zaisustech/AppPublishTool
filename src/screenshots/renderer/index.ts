import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, Browser } from "playwright";
import { findTemplate, ScreenEntry, ScreenshotManifest } from "../types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const TEMPLATES_ROOT = path.join(__dirname, "..", "templates");

export interface RenderTelemetry {
  screen: ScreenEntry;
  outputPath: string;
  /** True if the rendered DOM reported the copy overflowing its container — read by `validate`. */
  textOverflow: boolean;
}

export interface RenderOutcome {
  rendered: RenderTelemetry[];
  errors: { screen: ScreenEntry; message: string }[];
}

export interface RenderOptions {
  manifest: ScreenshotManifest;
  outputDir: string;
  /** Resolves a manifest screen's `source` to an absolute path of the real captured screenshot. */
  resolveScreenshotPath: (source: string) => string;
  /** Injected for tests; defaults to a real headless Chromium instance. */
  launchBrowser?: () => Promise<Browser>;
}

function toScreenshotData(screen: ScreenEntry, screenshotUrls: string[]): Record<string, unknown> {
  return {
    badge: screen.badge,
    title: screen.headline,
    description: screen.subheadline,
    screenshot: screenshotUrls[0],
    // Multi-image templates (e.g. two-phones) read screenshot2; single-image
    // templates simply never look for it.
    screenshot2: screenshotUrls[1],
    statusTime: screen.statusTime ?? "9:41",
    bezelRotation: screen.bezelRotation,
    screenshotFit: screen.screenshotFit,
    screenshotPosition: screen.screenshotPosition,
    showStatusBar: screen.showStatusBar,
    showSignal: screen.showSignal,
    showBattery: screen.showBattery,
    showDynamicIsland: screen.showDynamicIsland,
  };
}

/**
 * Renders every screen in a manifest to a PNG using the named template:
 * navigate to the template file, inject data via `window.__APP_SCREENSHOT_DATA__`
 * (read by every template before its own script finishes), then screenshot the
 * poster element at the template's declared canvas size.
 */
export async function renderManifest(options: RenderOptions): Promise<RenderOutcome> {
  const template = findTemplate(options.manifest.template);
  if (!template) {
    throw new Error(`Unknown template "${options.manifest.template}"`);
  }

  await fs.mkdir(options.outputDir, { recursive: true });

  const launch = options.launchBrowser ?? (() => chromium.launch());
  const browser = await launch();
  const rendered: RenderTelemetry[] = [];
  const errors: RenderOutcome["errors"] = [];

  try {
    const templateFileUrl = pathToFileURL(path.join(TEMPLATES_ROOT, template.file)).href;

    for (let i = 0; i < options.manifest.screens.length; i++) {
      const screen = options.manifest.screens[i];
      const screenshotPaths = [screen.source, ...(screen.sources ?? [])].map((source) =>
        options.resolveScreenshotPath(source)
      );

      let missingPath: string | undefined;
      for (const candidate of screenshotPaths) {
        try {
          await fs.access(candidate);
        } catch {
          missingPath = candidate;
          break;
        }
      }
      if (missingPath) {
        errors.push({ screen, message: `screenshot not found: ${missingPath}` });
        continue;
      }

      const page = await browser.newPage({
        viewport: { width: template.canvasWidth, height: template.canvasHeight },
      });

      try {
        const screenshotUrls = screenshotPaths.map((p) => pathToFileURL(p).href);
        await page.addInitScript(
          (data) => {
            (window as unknown as { __APP_SCREENSHOT_DATA__: unknown }).__APP_SCREENSHOT_DATA__ = data;
          },
          toScreenshotData(screen, screenshotUrls)
        );

        await page.goto(templateFileUrl);

        // The marketing copy block (`.copy`) has no fixed height — its text wraps
        // and grows the block naturally, so comparing an inner element's
        // scrollHeight/clientHeight is unreliable (line-box metrics can differ by
        // a few px from the laid-out box even with zero visual clipping). The
        // real failure mode this design cares about is copy growing tall enough
        // to visually collide with the phone mockup below it, so overflow is
        // measured as that collision instead. bold-hero/clean-minimal have a
        // `.copy` wrapper this applies to; hero-phone/two-phones don't wrap their
        // text in one container, so this check is a no-op (always false) for
        // them rather than an unreliable guess.
        const textOverflow = await page.evaluate(() => {
          const copy = document.querySelector(".copy");
          const device = document.querySelector(".device-stage, .device-anchor, .phone, .device");
          if (!copy || !device) return false;
          const copyRect = copy.getBoundingClientRect();
          const deviceRect = device.getBoundingClientRect();
          return copyRect.bottom > deviceRect.top;
        });

        const outputPath = path.join(options.outputDir, `${String(i + 1).padStart(2, "0")}-${path.basename(screen.source, path.extname(screen.source))}.png`);

        const posterHandle = (await page.$(template.posterSelector)) ?? (await page.$("body"));
        if (!posterHandle) {
          throw new Error("template has no .poster element or body to screenshot");
        }
        await posterHandle.screenshot({ path: outputPath });

        rendered.push({ screen, outputPath, textOverflow });
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  return { rendered, errors };
}
