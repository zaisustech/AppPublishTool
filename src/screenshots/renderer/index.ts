import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, Browser } from "playwright";
import { resolveScreenTemplate, findTemplate, ScreenEntry, ScreenshotManifest, DEVICE_SIZES, type DeviceSize } from "../types.js";
import { screenshotFilename } from "../slug.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const TEMPLATES_ROOT = path.join(__dirname, "..", "templates");

export interface RenderTelemetry {
  screen: ScreenEntry;
  /** The template this screen actually rendered with (its own override, or the manifest default). */
  templateId: string;
  outputPath: string;
  /** True if the rendered DOM reported the copy overflowing its container — read by `validate`. */
  textOverflow: boolean;
  /**
   * How much the primary screenshot had to be scaled up (displayed slot
   * width ÷ the source image's natural width) to fill its slot. >1 means
   * upscaling; undefined if it couldn't be measured. This is never a
   * distortion — `object-fit` scales uniformly — but a low-resolution
   * source scaled up a lot will look soft, which can *read* as "stretched"
   * even though nothing is non-uniformly stretched.
   */
  sourceUpscaleFactor?: number;
}

export interface RenderOutcome {
  rendered: RenderTelemetry[];
  errors: { screen: ScreenEntry; message: string }[];
}

export interface RenderOptions {
  manifest: ScreenshotManifest;
  /** Flat output directory — every screen's PNG is written directly here, named from its headline. */
  outputDir: string;
  /** Resolves a manifest screen's `source` to an absolute path of the real captured screenshot. */
  resolveScreenshotPath: (source: string) => string;
  /** Target device size for App Store screenshots. Overrides template canvas dimensions. */
  device?: DeviceSize;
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
    gradientColors: screen.gradientColors,
  };
}

/**
 * Renders every screen in a manifest to a PNG. Each screen resolves its own
 * template (its `template` field, or the manifest's default) independently,
 * so a single manifest can mix templates for visual variety: navigate to
 * that screen's template file, inject data via `window.__APP_SCREENSHOT_DATA__`
 * (read by every template before its own script finishes), then screenshot
 * the poster element at that template's declared canvas size.
 */
export async function renderManifest(options: RenderOptions): Promise<RenderOutcome> {
  // Create the output directory before launching the browser — if this
  // throws (permission denied, invalid path, disk full), there's no browser
  // process yet to leak.
  await fs.mkdir(options.outputDir, { recursive: true });

  // Resolve target device dimensions — overrides template canvas for iPhone templates
  const deviceDims = options.device ? DEVICE_SIZES[options.device] : undefined;

  const launch = options.launchBrowser ?? (() => chromium.launch());
  const browser = await launch();
  const rendered: RenderTelemetry[] = [];
  const errors: RenderOutcome["errors"] = [];

  try {
    for (let i = 0; i < options.manifest.screens.length; i++) {
      const screen = options.manifest.screens[i];
      const template = resolveScreenTemplate(options.manifest, screen);
      if (!template) {
        errors.push({ screen, message: `Unknown template "${screen.template ?? options.manifest.template}"` });
        continue;
      }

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

      // Use device dimensions for iPhone templates, template dimensions for iPad/others
      const isIphone = template.id === "bold-hero" || template.id === "clean-minimal";
      const isIpad = options.device === "ipad";
      let canvasWidth = template.canvasWidth;
      let canvasHeight = template.canvasHeight;
      let effectiveTemplate = template;

      if (isIpad) {
        // Force ipad-hero template for iPad device regardless of manifest template
        const ipadTemplate = findTemplate("ipad-hero");
        if (ipadTemplate) {
          canvasWidth = deviceDims?.width ?? ipadTemplate.canvasWidth;
          canvasHeight = deviceDims?.height ?? ipadTemplate.canvasHeight;
          effectiveTemplate = ipadTemplate;
        }
      } else if (deviceDims && isIphone) {
        canvasWidth = deviceDims.width;
        canvasHeight = deviceDims.height;
      }

      const page = await browser.newPage({
        viewport: { width: canvasWidth, height: canvasHeight },
      });

      try {
        const screenshotUrls = screenshotPaths.map((p) => pathToFileURL(p).href);
        await page.addInitScript(
          (data) => {
            (window as unknown as { __APP_SCREENSHOT_DATA__: unknown }).__APP_SCREENSHOT_DATA__ = data;
          },
          toScreenshotData(screen, screenshotUrls)
        );

        const templateFileUrl = pathToFileURL(path.join(TEMPLATES_ROOT, effectiveTemplate.file)).href;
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

        // Measures the primary <img>'s natural (source) resolution against its
        // displayed slot size. `object-fit` never distorts proportions (it scales
        // uniformly), but a small source scaled up a lot looks soft — worth
        // surfacing so it isn't mistaken for a template bug.
        const sourceUpscaleFactor = await page.evaluate(() => {
          const img = document.querySelector("img") as HTMLImageElement | null;
          if (!img || !img.naturalWidth) return undefined;
          const displayWidth = img.getBoundingClientRect().width;
          return displayWidth / img.naturalWidth;
        });

        const outputPath = path.join(options.outputDir, screenshotFilename(screen.headline, i + 1));

        const posterHandle = (await page.$(template.posterSelector)) ?? (await page.$("body"));
        if (!posterHandle) {
          throw new Error(`template "${template.id}" has no ${template.posterSelector} element or body to screenshot`);
        }
        await posterHandle.screenshot({ path: outputPath });

        rendered.push({ screen, templateId: template.id, outputPath, textOverflow, sourceUpscaleFactor });
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  return { rendered, errors };
}
