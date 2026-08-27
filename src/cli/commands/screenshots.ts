import path from "node:path";
import { promises as fs } from "node:fs";
import { captureScreenshots } from "../../screenshots/capture.js";
import { planScreenshots } from "../../screenshots/planning.js";
import { renderManifest, RenderOutcome } from "../../screenshots/renderer/index.js";
import { validateScreenshots } from "../../screenshots/validation.js";
import { validateManifestSchema, validateManifestSources } from "../../screenshots/manifestValidation.js";
import { findTemplate, ScreenshotManifest } from "../../screenshots/types.js";
import {
  rawScreenshotsDir,
  manifestPath,
  draftManifestPath,
  renderedDir,
  telemetryPath,
} from "../../screenshots/paths.js";
import { readAppFacts } from "../../state/appFacts.js";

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

export async function runCaptureCommand(cwd: string, screens: string[], from?: string): Promise<number> {
  const rawDir = rawScreenshotsDir(cwd);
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

export async function runPlanCommand(cwd: string, draftPath?: string): Promise<number> {
  const draftFile = draftPath ?? draftManifestPath(cwd);
  const draft = await readJson<ScreenshotManifest>(draftFile);
  if (!draft) {
    console.error(`Could not read draft manifest at ${draftFile}. Provide one with --draft <path>.`);
    return 1;
  }

  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const rawDir = rawScreenshotsDir(cwd);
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

export async function runRenderCommand(cwd: string): Promise<number> {
  const manifest = await readJson<ScreenshotManifest>(manifestPath(cwd));
  if (!manifest) {
    console.error(`No manifest found at ${manifestPath(cwd)}. Run \`zapp screenshots plan\` first.`);
    return 1;
  }

  const rawDir = rawScreenshotsDir(cwd);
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

  const outputDir = path.join(renderedDir(cwd), manifest.template);

  const outcome: RenderOutcome = await renderManifest({
    manifest,
    outputDir,
    resolveScreenshotPath: (source) => path.join(rawDir, source),
  });

  await writeJson(telemetryPath(cwd), outcome);

  for (const r of outcome.rendered) {
    console.log(`  ✓ ${r.outputPath}${r.textOverflow ? " (text overflow!)" : ""}`);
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

  const outcome = await readJson<RenderOutcome>(telemetryPath(cwd));
  if (!outcome) {
    console.error(`No render telemetry found at ${telemetryPath(cwd)}. Run \`zapp screenshots render\` first.`);
    return 1;
  }

  const template = findTemplate(manifest.template);
  if (!template) {
    console.error(`Unknown template "${manifest.template}".`);
    return 1;
  }

  const report = await validateScreenshots({
    manifest,
    rendered: outcome.rendered,
    requiredDimensions: { width: template.canvasWidth, height: template.canvasHeight },
  });

  console.log(`Expected ${report.expectedCount} screenshot(s), rendered ${report.actualCount}.`);
  for (const file of report.files) {
    const status = file.errors.length === 0 ? "✓" : "✗";
    console.log(`  ${status} ${file.path}${file.errors.length ? ` — ${file.errors.join("; ")}` : ""}`);
  }

  console.log(report.valid ? "Validation passed." : "Validation FAILED — this blocks downstream use.");
  return report.valid ? 0 : 1;
}
