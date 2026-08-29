import path from "node:path";
import { promises as fs } from "node:fs";
import { captureScreenshots } from "../../screenshots/capture.js";
import { planScreenshots } from "../../screenshots/planning.js";
import { renderManifest, RenderTelemetry } from "../../screenshots/renderer/index.js";
import { validateScreenshots } from "../../screenshots/validation.js";
import { validateManifestSchema, validateManifestSources } from "../../screenshots/manifestValidation.js";
import { compressScreenshot, type CompressResult } from "../../screenshots/compress.js";
import { ScreenshotManifest, DEVICE_SIZES, DEFAULT_DEVICE, type DeviceSize } from "../../screenshots/types.js";
import { manifestPath } from "../../screenshots/paths.js";
import { readAppFacts } from "../../state/appFacts.js";
import { readConfig, resolveScreenshotsOutputDir, resolveScreenshotsRawDir } from "../../state/config.js";
import { findAscApp, uploadAscScreenshots, resolvePrimaryLocaleId, resolveVersionId, type AscCommandExecutor } from "../../integrations/asc/index.js";
import { findGpcApp, syncScreenshots, type GpcCommandExecutor } from "../../integrations/gpc/index.js";
import { readPngInfo } from "../../screenshots/pngInfo.js";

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
  rawDirOverride?: string,
  device?: "6.5" | "ipad",
  compress?: boolean,
  maxBytes?: number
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

  const dims = device ? DEVICE_SIZES[device] : DEVICE_SIZES[DEFAULT_DEVICE];
  console.log(`Device: ${device ?? DEFAULT_DEVICE}" (${dims.width}x${dims.height})`);

  const outcome = await renderManifest({
    manifest,
    outputDir,
    resolveScreenshotPath: (source) => path.join(rawDir, source),
    device: device ?? DEFAULT_DEVICE,
  });

  await cleanupStaleOutputs(outputDir, new Set(outcome.rendered.map((r) => r.outputPath)));

  // Compress screenshots if requested
  if (compress && outcome.rendered.length > 0) {
    console.log("\nCompressing screenshots...");
    for (const r of outcome.rendered) {
      const pngPath = r.outputPath;
      const jpgPath = pngPath.replace(/\.png$/, ".jpg");
      const result = await compressScreenshot(pngPath, jpgPath, { maxBytes });
      const sizeMB = (result.outputSize / (1024 * 1024)).toFixed(2);
      const inputMB = (result.inputSize / (1024 * 1024)).toFixed(2);
      if (result.compressed) {
        console.log(`  ✓ ${path.basename(jpgPath)}: ${inputMB}MB → ${sizeMB}MB (q${result.quality})`);
        // Remove original PNG, keep compressed JPG
        await fs.unlink(pngPath).catch(() => {});
      } else {
        console.log(`  ${path.basename(pngPath)}: ${inputMB}MB (already under limit)`);
      }
    }
  }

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

export async function runUploadCommand(
  cwd: string,
  platform: "ios" | "android" | "both",
  version?: string,
  deviceType?: string,
  confirm?: boolean,
  dryRun?: boolean,
  replace?: boolean,
  skipExisting?: boolean,
  lang?: string,
  ascExecutor?: AscCommandExecutor,
  gpcExecutor?: GpcCommandExecutor
): Promise<number> {
  const manifest = await readJson<ScreenshotManifest>(manifestPath(cwd));
  if (!manifest) {
    console.error(`No manifest found at ${manifestPath(cwd)}. Run \`zapp screenshots render\` first.`);
    return 1;
  }

  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const outputDir = resolveScreenshotsOutputDir(cwd, await readConfig(cwd));

  // Collect rendered screenshots (check .png first, then .jpg for compressed)
  const renderedScreens: Array<{ file: string; screen: ScreenshotManifest["screens"][number] }> = [];
  for (const screen of manifest.screens) {
    if (!screen.rendered) continue;
    const pngPath = path.resolve(cwd, screen.rendered.path);
    const jpgPath = pngPath.replace(/\.png$/, ".jpg");
    let filePath = pngPath;
    try {
      await fs.access(filePath);
    } catch {
      // Try .jpg fallback (compressed output)
      try {
        await fs.access(jpgPath);
        filePath = jpgPath;
      } catch {
        console.error(`  ✗ Rendered file not found: ${screen.rendered.path}`);
        continue;
      }
    }
    renderedScreens.push({ file: filePath, screen });
  }

  if (renderedScreens.length === 0) {
    console.error("No rendered screenshots found. Run `zapp screenshots render` first.");
    return 1;
  }

  console.log(`Found ${renderedScreens.length} rendered screenshot(s) to upload.\n`);

  let exitCode = 0;

  // iOS upload
  if (platform === "ios" || platform === "both") {
    console.log("=== iOS (App Store Connect) ===\n");

    const iosBundleId = facts.platforms.ios?.bundleIdentifier?.value;
    if (!iosBundleId) {
      console.error("  ✗ No iOS bundle identifier found in app facts");
      exitCode = 1;
    } else if (facts.platforms.ios?.bundleIdentifier?.status !== "VERIFIED") {
      console.error(`  ✗ iOS bundle identifier status is ${facts.platforms.ios?.bundleIdentifier?.status}, must be VERIFIED`);
      exitCode = 1;
    } else {
      // Find the ASC app
      const appResult = await findAscApp(iosBundleId, facts.platforms.ios.bundleIdentifier.status, ascExecutor);
      if (!appResult.found) {
        console.error(`  ✗ ${appResult.detail}`);
        exitCode = 1;
      } else {
        console.log(`  App: ${appResult.appName} (${appResult.appId})`);

        // Auto-detect device type from rendered dimensions if not specified
        let iosDeviceType = deviceType;
        if (!iosDeviceType && renderedScreens.length > 0) {
          const filePath = renderedScreens[0].file;
          let width = 0;
          let height = 0;
          if (filePath.endsWith(".png")) {
            const pngInfo = await readPngInfo(filePath);
            width = pngInfo.width ?? 0;
            height = pngInfo.height ?? 0;
          } else {
            // For JPG, use sharp to get dimensions
            const { default: sharp } = await import("sharp");
            const meta = await sharp(filePath).metadata();
            width = meta.width ?? 0;
            height = meta.height ?? 0;
          }
          if (width === 2048 && height === 2732) {
            iosDeviceType = "IPAD_PRO_3GEN_129";
          } else if (width === 1242 && height === 2688) {
            iosDeviceType = "IPHONE_65";
          } else {
            iosDeviceType = "IPHONE_65"; // fallback
          }
        }
        iosDeviceType = iosDeviceType || "IPHONE_65";

        if (!version) {
          // Try to find the editable version
          console.log("  ⚠ No version specified. Use --version to specify a version string.");
          exitCode = 1;
        } else {
          console.log(`  Version: ${version}`);
          console.log(`  Device type: ${iosDeviceType}`);
          console.log(`  Rendered screenshots directory: ${outputDir}`);

          if (dryRun) {
            console.log("\n  [DRY RUN] Would upload:");
            for (const { file } of renderedScreens) {
              console.log(`    ${path.relative(cwd, file)}`);
            }
          } else {
            console.log("\n  Uploading...");

            // Resolve version ID and primary locale ID for direct upload
            const versionId = await resolveVersionId(appResult.appId!, version, ascExecutor);
            if (!versionId) {
              console.error(`  ✗ Could not resolve version "${version}" on ASC`);
              exitCode = 1;
            } else {
              const localeId = await resolvePrimaryLocaleId(appResult.appId!, versionId, ascExecutor);
              if (!localeId) {
                console.error(`  ✗ Could not resolve version localizations for version "${version}"`);
                exitCode = 1;
              } else {
                // Upload each screenshot directly using --version-localization
                let allSuccess = true;
                for (const { file } of renderedScreens) {
                  const result = await uploadAscScreenshots({
                    versionLocalizationId: localeId,
                    path: file,
                    deviceType: iosDeviceType,
                    confirm,
                    replace,
                    skipExisting,
                    dryRun,
                  }, ascExecutor);

                  if (result.uploaded) {
                    console.log(`  ✓ ${path.basename(file)}: ${result.detail}`);
                  } else {
                    console.error(`  ✗ ${path.basename(file)}: ${result.detail}`);
                    allSuccess = false;
                  }
                }

                if (!allSuccess) {
                  exitCode = 1;
                }
              }
            }
          }
        }
      }
    }
    console.log();
  }

  // Android upload
  if (platform === "android" || platform === "both") {
    console.log("=== Android (Google Play) ===\n");

    const androidPackageName = facts.platforms.android?.packageName?.value;
    if (!androidPackageName) {
      console.error("  ✗ No Android package name found in app facts");
      exitCode = 1;
    } else if (facts.platforms.android?.packageName?.status !== "VERIFIED") {
      console.error(`  ✗ Android package name status is ${facts.platforms.android?.packageName?.status}, must be VERIFIED`);
      exitCode = 1;
    } else {
      console.log(`  Package: ${androidPackageName}`);
      console.log(`  Rendered screenshots directory: ${outputDir}`);

      // For Android, we need to organize screenshots by type
      // Google Play expects screenshots in a specific directory structure
      const androidLang = lang || "en-US";
      const androidType = "phoneScreenshots"; // Default type

      console.log(`  Language: ${androidLang}`);
      console.log(`  Type: ${androidType}`);

      if (dryRun) {
        console.log("\n  [DRY RUN] Would sync:");
        for (const { file } of renderedScreens) {
          console.log(`    ${path.relative(cwd, file)}`);
        }
      } else {
        console.log("\n  Syncing...");
        const result = await syncScreenshots({
          packageName: androidPackageName,
          dir: outputDir,
          lang: androidLang,
          type: androidType,
          delete: replace,
          dryRun,
        }, gpcExecutor);

        if (result.synced) {
          console.log(`  ✓ ${result.detail}`);
          if (result.uploadedCount !== undefined) {
            console.log(`    Uploaded: ${result.uploadedCount} screenshot(s)`);
          }
          if (result.deletedCount !== undefined && result.deletedCount > 0) {
            console.log(`    Deleted: ${result.deletedCount} screenshot(s)`);
          }
        } else {
          console.error(`  ✗ ${result.detail}`);
          exitCode = 1;
        }
      }
    }
    console.log();
  }

  if (exitCode === 0) {
    console.log("Screenshot upload completed successfully.");
  } else {
    console.log("Screenshot upload completed with errors.");
  }

  return exitCode;
}
