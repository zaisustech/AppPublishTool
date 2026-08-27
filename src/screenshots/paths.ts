import path from "node:path";
import { PUBLISHER_DIR } from "../state/appFacts.js";

/**
 * `.publisher/manifest.json` is the single file for the whole screenshot
 * pipeline — a sibling of `.publisher/app-facts.json` and `.publisher/config.json`,
 * not nested in its own subfolder (there's nothing else to group it with).
 * Never binary content, never split across multiple JSON files. Raw captures
 * and rendered previews live at user-configurable paths outside `.publisher/`;
 * see `src/state/config.ts`'s `resolveScreenshotsRawDir`/`resolveScreenshotsOutputDir`.
 *
 * One manifest, edited/overwritten in place at each stage:
 * - `zapp init` scaffolds it with placeholder screens.
 * - You (or an AI) edit it directly with real copy/sources.
 * - `zapp screenshots plan` re-validates it in place, dropping any screen
 *   that fails (reported to the console, not preserved elsewhere).
 * - `zapp screenshots render` reads it, generates each screen's preview
 *   image, and adds `rendered: { path, template, textOverflow }`
 *   (a workspace-relative path) back onto each screen it produced.
 */
export function manifestPath(root: string): string {
  return path.join(root, PUBLISHER_DIR, "manifest.json");
}
