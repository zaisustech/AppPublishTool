import path from "node:path";
import { readJsonIfExists, firstExisting } from "./fsSafe.js";

const APP_CONFIG_CANDIDATES = ["app.config.ts", "app.config.js", "app.config.cjs", "app.config.mjs"];

export interface AppConfigInfo {
  /** app.json, if present (may coexist with a app.config.* that layers on top of it). */
  appJson: { present: boolean; path: string; json?: unknown };
  /** Path to whichever app.config.* file is present, if any. */
  appConfigPath: string | null;
  usesDynamicConfig: boolean;
}

/**
 * Detects which static configuration files a project has (app.json / app.config.*).
 * This is presence detection only — the effective values must come from the resolved
 * Expo config (see expoConfig.ts), never from statically parsing these files, since
 * app.config.js/.ts can contain arbitrary logic.
 */
export async function inspectAppConfig(root: string): Promise<AppConfigInfo> {
  const appJsonPath = path.join(root, "app.json");
  const appJson = await readJsonIfExists(appJsonPath);
  const appConfigPath = await firstExisting(root, APP_CONFIG_CANDIDATES);

  return {
    appJson: { present: appJson.present, path: appJsonPath, json: appJson.json },
    appConfigPath,
    usesDynamicConfig: appConfigPath !== null,
  };
}
