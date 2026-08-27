import { promises as fs } from "node:fs";
import path from "node:path";
import { PUBLISHER_DIR } from "./appFacts.js";

export const DEFAULT_SCREENSHOTS_RAW_DIR = "screenshots-raw";
export const DEFAULT_SCREENSHOTS_OUTPUT_DIR = "screenshots-preview";

/**
 * User preferences that must survive a re-run of `discover`. Deliberately
 * separate from app-facts.json: that file is fully rebuilt from scratch on
 * every `discover`/`init` run, so anything written there would be silently
 * lost the next time discovery runs. This file is never touched by discover.
 *
 * `.publisher/` itself holds only JSON state (this file, app-facts.json,
 * the screenshot manifest — render results are written back into that same
 * manifest, no separate telemetry file) — no binary screenshot content. Raw
 * captures and rendered previews both live at user-visible, user-configurable
 * paths outside `.publisher/`.
 */
export interface PublisherConfig {
  /** Directory (relative to project root) raw/captured screenshots are read from. */
  screenshotsRawDir?: string;
  /** Directory (relative to project root) rendered screenshot previews are written to. */
  screenshotsOutputDir?: string;
}

export function configPath(root: string): string {
  return path.join(root, PUBLISHER_DIR, "config.json");
}

export async function readConfig(root: string): Promise<PublisherConfig> {
  try {
    const raw = await fs.readFile(configPath(root), "utf8");
    return JSON.parse(raw) as PublisherConfig;
  } catch {
    return {};
  }
}

export async function writeConfig(root: string, config: PublisherConfig): Promise<string> {
  const dir = path.join(root, PUBLISHER_DIR);
  await fs.mkdir(dir, { recursive: true });
  const filePath = configPath(root);
  await fs.writeFile(filePath, JSON.stringify(config, null, 2) + "\n", "utf8");
  return filePath;
}

/** Resolves the absolute directory raw/captured screenshots should be read from. */
export function resolveScreenshotsRawDir(root: string, config: PublisherConfig): string {
  return path.join(root, config.screenshotsRawDir ?? DEFAULT_SCREENSHOTS_RAW_DIR);
}

/** Resolves the absolute directory rendered screenshot previews should be written to. */
export function resolveScreenshotsOutputDir(root: string, config: PublisherConfig): string {
  return path.join(root, config.screenshotsOutputDir ?? DEFAULT_SCREENSHOTS_OUTPUT_DIR);
}
