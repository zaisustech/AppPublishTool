import path from "node:path";
import { PUBLISHER_DIR } from "../state/appFacts.js";

export function screenshotsDir(root: string): string {
  return path.join(root, PUBLISHER_DIR, "screenshots");
}

export function rawScreenshotsDir(root: string): string {
  return path.join(screenshotsDir(root), "raw");
}

export function manifestPath(root: string): string {
  return path.join(screenshotsDir(root), "manifest.json");
}

export function draftManifestPath(root: string): string {
  return path.join(screenshotsDir(root), "draft-manifest.json");
}

export function renderedDir(root: string): string {
  return path.join(screenshotsDir(root), "rendered");
}

export function telemetryPath(root: string): string {
  return path.join(renderedDir(root), "telemetry.json");
}
