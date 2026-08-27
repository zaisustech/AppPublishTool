import path from "node:path";
import { promises as fs } from "node:fs";
import { captureScreenshots } from "../../screenshots/capture.js";
import { planScreenshots } from "../../screenshots/planning.js";
import { renderManifest, RenderTelemetry } from "../../screenshots/renderer/index.js";
import { validateScreenshots } from "../../screenshots/validation.js";
import { validateManifestSchema, validateManifestSources } from "../../screenshots/manifestValidation.js";
import { ScreenshotManifest } from "../../screenshots/types.js";
import { manifestPath } from "../../screenshots/paths.js";
import { readAppFacts } from "../../state/appFacts.js";
import { readConfig, resolveScreenshotsOutputDir, resolveScreenshotsRawDir } from "../../state/config.js";

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
}

async function resolveRawDir(cwd: string, override?: string): Promise<string> {
  return override ? path.resolve(cwd, override) : resolveScreenshotsRawDir(cwd, await readConfig(cwd));
}

export async function runCaptureCommand(
  cwd: string,
  screens: string[],
  from?: string,
  rawDirOverride?: string
): Promise<number> {
  const rawDir = await resolveRawDir(cwd, rawDirOverride);
  const importFromDir = from ? path.resolve(cwd, from) : undefined;
  const result = await captureScreenshots({ rawDir, requestedScreens: screens, importFromDir });

  console.log(`Raw screenshots directory: ${rawDir}`);
  if (importFromDir) {
    console.log(`Imported from: ${importFromDir}`);
  }
  for (const shot of result.captured) {
    console.log(`  ✓ ${shot.name} (${shot.source})`);
  }
  for (const skip of result.importSkips) {
    console.log(`  ⚠ skipped ${skip.fromPath} — ${skip.reason}`);
  }
  for (const gap of result.gaps) {
    console.log(`  ✗ ${gap.name} — ${gap.reason}`);
  }

  return result.gaps.length > 0 ? 1 : 0;
}

export async function runPlanCommand(cwd: string, rawDirOverride?: string): Promise<number> {
  const draft = await readJson<ScreenshotManifest>(manifestPath(cwd));
  if (!draft) {
    console.error(`Could not read ${manifestPath(cwd)}. Run \`zapp init\` first, or create it yourself.`);
    return 1;
  }

  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const rawDir = await resolveRawDir(cwd, rawDirOverride);
  let capturedFiles: string[] = [];
  try {
    capturedFiles = await fs.readdir(rawDir);
  } catch {
    capturedFiles = [];
  }

  const { manifest, rejected } = planScreenshots({ draftManifest: draft, capturedFiles, appFacts: facts });

  const schemaResult = await validateManifestSchema(manifest);
  if (!schemaResult.valid) {
    console.error("Generated manifest failed schema validation:");
    for (const err of schemaResult.errors) console.error(`  ${err}`);
    return 1;
  }

  await writeJson(manifestPath(cwd), manifest);

  console.log(`Wrote ${manifestPath(cwd)} with ${manifest.screens.length} screen(s).`);
  for (const r of rejected) {
    console.log(`  ✗ rejected "${r.screen.source}" — ${r.reason}`);
  }

  return rejected.length > 0 ? 1 : 0;
}

/**
 * Removes stale PNGs left over in the output directory from a previous
 * render (e.g. a headline changed, so the old flat-named file is now
 * orphaned) — scans the output directory's actual current contents rather
 * than trusting any remembered history, so it works whether or not a
 * `plan` happened in between. Only ever touches `.png` files, and only
 * ones not part of this run's fresh output — never a blind wipe of the
 * (possibly user-chosen) directory.
 */
async function cleanupStaleOutputs(outputDir: string, keepAbsolutePaths: Set<string>): Promise<void> {
  let existing: string[];
  try {
    existing = await fs.readdir(outputDir);
  } catch {
    return;
  }

  for (const name of existing) {
    if (!name.toLowerCase().endsWith(".png")) continue;
    const absolutePath = path.join(outputDir, name);
    if (keepAbsolutePaths.has(absolutePath)) continue;
    try {
      await fs.unlink(absolutePath);
    } catch {
      // Already gone, or a permissions issue — leave it alone.
    }
  }
}

export async function runRenderCommand(
  cwd: string,
  outputDirOverride?: string,
  rawDirOverride?: string
): Promise<number> {
  const manifest = await readJson<ScreenshotManifest>(manifestPath(cwd));
  if (!manifest) {
    console.error(`No manifest found at ${manifestPath(cwd)}. Run \`zapp screenshots plan\` first.`);
    return 1;
  }

  const rawDir = await resolveRawDir(cwd, rawDirOverride);
  let capturedFiles: string[] = [];
  try {
    capturedFiles = await fs.readdir(rawDir);
  } catch {
    capturedFiles = [];
  }

  const sourceCheck = validateManifestSources(manifest, capturedFiles);
  if (!sourceCheck.valid) {
    console.error("Manifest references screenshots that were never captured — rejected before render:");
    for (const missing of sourceCheck.missing) console.error(`  ${missing}`);
    return 1;
  }

  const outputDir = outputDirOverride
    ? path.resolve(cwd, outputDirOverride)
    : resolveScreenshotsOutputDir(cwd, await readConfig(cwd));

  const outcome = await renderManifest({
    manifest,
    outputDir,
    resolveScreenshotPath: (source) => path.join(rawDir, source),
  });

  await cleanupStaleOutputs(outputDir, new Set(outcome.rendered.map((r) => r.outputPath)));

  const renderedByScreen = new Map<ScreenshotManifest["screens"][number], RenderTelemetry>(
    outcome.rendered.map((r) => [r.screen, r])
  );
  const updatedManifest: ScreenshotManifest = {
    ...manifest,
    screens: manifest.screens.map((screen) => {
      const telemetry = renderedByScreen.get(screen);
      if (!telemetry) {
        const { rendered: _dropped, ...rest } = screen;
        return rest;
      }
      return {
        ...screen,
        rendered: {
          path: path.relative(cwd, telemetry.outputPath),
          template: telemetry.templateId,
          textOverflow: telemetry.textOverflow,
          sourceUpscaleFactor: telemetry.sourceUpscaleFactor,
        },
      };
    }),
  };
  await writeJson(manifestPath(cwd), updatedManifest);

  console.log(`Preview output directory: ${outputDir}`);
  for (const r of outcome.rendered) {
    console.log(`  ✓ [${r.templateId}] ${path.relative(cwd, r.outputPath)}${r.textOverflow ? " (text overflow!)" : ""}`);
  }
  for (const e of outcome.errors) {
    console.log(`  ✗ ${e.screen.source} — ${e.message}`);
  }

  return outcome.errors.length > 0 ? 1 : 0;
}

export async function runValidateCommand(cwd: string): Promise<number> {
  const manifest = await readJson<ScreenshotManifest>(manifestPath(cwd));
  if (!manifest) {
    console.error(`No manifest found at ${manifestPath(cwd)}. Run \`zapp screenshots plan\` first.`);
    return 1;
  }

  const rendered: RenderTelemetry[] = [];
  for (const screen of manifest.screens) {
    if (!screen.rendered) continue;
    rendered.push({
      screen,
      templateId: screen.rendered.template,
      outputPath: path.resolve(cwd, screen.rendered.path),
      textOverflow: screen.rendered.textOverflow,
      sourceUpscaleFactor: screen.rendered.sourceUpscaleFactor,
    });
  }

  if (rendered.length === 0) {
    console.error("No rendered screens found in the manifest. Run `zapp screenshots render` first.");
    return 1;
  }

  const report = await validateScreenshots({ manifest, rendered });

  console.log(`Expected ${report.expectedCount} screenshot(s), rendered ${report.actualCount}.`);
  for (const file of report.files) {
    const status = file.errors.length === 0 ? "✓" : "✗";
    console.log(`  ${status} ${path.relative(cwd, file.path)}${file.errors.length ? ` — ${file.errors.join("; ")}` : ""}`);
    for (const warning of file.warnings) {
      console.log(`    ⚠ ${warning}`);
    }
  }

  console.log(report.valid ? "Validation passed." : "Validation FAILED — this blocks downstream use.");
  return report.valid ? 0 : 1;
}
