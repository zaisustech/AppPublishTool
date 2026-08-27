import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";

export type ScreenshotSource = "ios-simulator" | "android-emulator" | "provided" | "imported";

export interface CapturedScreenshot {
  name: string;
  path: string;
  source: ScreenshotSource;
}

export interface CaptureGap {
  name: string;
  reason: string;
}

export interface ImportSkip {
  name: string;
  fromPath: string;
  reason: string;
}

export interface CaptureResult {
  captured: CapturedScreenshot[];
  gaps: CaptureGap[];
  /** Files found under `importFromDir` that were not copied in (e.g. a name collision). */
  importSkips: ImportSkip[];
}

/** Writes a raw screenshot for `name` to `outputPath` from the running iOS Simulator. */
export type SimulatorCaptureExecutor = (outputPath: string) => Promise<void>;

export const defaultSimulatorCaptureExecutor: SimulatorCaptureExecutor = (outputPath) =>
  new Promise((resolve, reject) => {
    execFile("xcrun", ["simctl", "io", "booted", "screenshot", outputPath], (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });

/** Writes a raw screenshot for `name` to `outputPath` from the running Android Emulator. */
export type EmulatorCaptureExecutor = (outputPath: string) => Promise<void>;

export const defaultEmulatorCaptureExecutor: EmulatorCaptureExecutor = (outputPath) =>
  new Promise((resolve, reject) => {
    execFile("adb", ["exec-out", "screencap", "-p"], { encoding: "buffer", maxBuffer: 20 * 1024 * 1024 }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      fs.writeFile(outputPath, stdout).then(resolve, reject);
    });
  });

export interface CaptureOptions {
  /** Directory raw screenshots are read from/written to — the pipeline's single source of truth for `source` lookups. */
  rawDir: string;
  /**
   * Optional directory elsewhere in the workspace to import screenshots from
   * (searched recursively) — for screenshots that already exist somewhere in
   * the project instead of being placed directly in `rawDir`. Matching image
   * files are copied into `rawDir` by basename; a name collision with a
   * different file already in `rawDir` is skipped, not overwritten.
   */
  importFromDir?: string;
  /** Screen names to attempt capturing from a simulator/emulator, if available. */
  requestedScreens?: string[];
  simulatorExecutor?: SimulatorCaptureExecutor;
  emulatorExecutor?: EmulatorCaptureExecutor;
  /** Set false to skip attempting a simulator capture (e.g. non-macOS host). */
  trySimulator?: boolean;
  /** Set false to skip attempting an emulator capture. */
  tryEmulator?: boolean;
}

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const IGNORED_IMPORT_DIRS = new Set(["node_modules", ".git", "dist", "build", ".expo"]);

async function listProvidedScreenshots(rawDir: string): Promise<CapturedScreenshot[]> {
  try {
    const entries = await fs.readdir(rawDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => ({ name: e.name, path: path.join(rawDir, e.name), source: "provided" as const }));
  } catch {
    return [];
  }
}

async function findImageFiles(dir: string, maxFiles = 2000): Promise<string[]> {
  const results: string[] = [];

  async function walk(current: string): Promise<void> {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) return;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_IMPORT_DIRS.has(entry.name)) continue;
        await walk(full);
      } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        results.push(full);
      }
    }
  }

  await walk(dir);
  return results;
}

async function importFromWorkspace(
  rawDir: string,
  importFromDir: string,
  alreadyPresent: Set<string>
): Promise<{ imported: CapturedScreenshot[]; skipped: ImportSkip[] }> {
  const imported: CapturedScreenshot[] = [];
  const skipped: ImportSkip[] = [];

  const found = await findImageFiles(importFromDir);
  for (const sourcePath of found) {
    const name = path.basename(sourcePath);
    const destPath = path.join(rawDir, name);

    if (alreadyPresent.has(name)) {
      skipped.push({ name, fromPath: sourcePath, reason: `a different file named "${name}" already exists in the raw-screenshots directory` });
      continue;
    }

    await fs.copyFile(sourcePath, destPath);
    alreadyPresent.add(name);
    imported.push({ name, path: destPath, source: "imported" });
  }

  return { imported, skipped };
}

/**
 * Captures raw app screenshots. Developer-provided files already present in
 * `rawDir` are always recognized. If `importFromDir` is set, matching image
 * files found anywhere under it are copied into `rawDir` first. Simulator/
 * emulator capture for any requested screen not already provided/imported is
 * attempted only if enabled and available; a screen that cannot be captured
 * by any means is reported as a gap, never filled with a fabricated
 * placeholder image.
 */
export async function captureScreenshots(options: CaptureOptions): Promise<CaptureResult> {
  const {
    rawDir,
    importFromDir,
    requestedScreens = [],
    simulatorExecutor = defaultSimulatorCaptureExecutor,
    emulatorExecutor = defaultEmulatorCaptureExecutor,
    trySimulator = true,
    tryEmulator = true,
  } = options;

  await fs.mkdir(rawDir, { recursive: true });

  const provided = await listProvidedScreenshots(rawDir);
  const knownNames = new Set(provided.map((p) => p.name));

  const captured: CapturedScreenshot[] = [...provided];
  const importSkips: ImportSkip[] = [];

  if (importFromDir) {
    const { imported, skipped } = await importFromWorkspace(rawDir, importFromDir, knownNames);
    captured.push(...imported);
    importSkips.push(...skipped);
  }

  const capturedNames = new Set(captured.map((c) => c.name));
  const gaps: CaptureGap[] = [];

  for (const screen of requestedScreens) {
    const fileName = screen.endsWith(".png") ? screen : `${screen}.png`;
    if (capturedNames.has(fileName)) continue;

    const outputPath = path.join(rawDir, fileName);
    let capturedThisScreen = false;

    if (trySimulator) {
      try {
        await simulatorExecutor(outputPath);
        captured.push({ name: fileName, path: outputPath, source: "ios-simulator" });
        capturedThisScreen = true;
      } catch {
        // Simulator not available or capture failed — fall through to emulator/gap.
      }
    }

    if (!capturedThisScreen && tryEmulator) {
      try {
        await emulatorExecutor(outputPath);
        captured.push({ name: fileName, path: outputPath, source: "android-emulator" });
        capturedThisScreen = true;
      } catch {
        // Emulator not available or capture failed — falls through to gap below.
      }
    }

    if (!capturedThisScreen) {
      gaps.push({ name: fileName, reason: "no provided file, simulator, or emulator produced this screen" });
    }
  }

  return { captured, gaps, importSkips };
}
