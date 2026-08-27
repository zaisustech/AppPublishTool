import { AppFacts } from "../state/appFacts.js";
import { ScreenshotManifest, TEMPLATE_REGISTRY } from "./types.js";

/**
 * Builds a starter draft manifest from detected capability evidence, so
 * `zapp init` gives you a filled-in-enough starting point instead of an empty
 * file. Only capabilities with *some* evidence (installed/imported/configured/
 * used) get a placeholder screen — copy and the screenshot `source` are left
 * as obvious TODOs for a human/AI to replace with the real thing; `screenshots
 * plan` still rejects any screen whose source/feature isn't backed by a real
 * captured screenshot and real evidence, so a placeholder can never slip
 * through unedited.
 */
export function scaffoldDraftManifest(
  appFacts: AppFacts,
  templateId: string = TEMPLATE_REGISTRY[0].id
): ScreenshotManifest {
  const evidenced = appFacts.capabilities.filter(
    (c) => c.installed || c.imported || c.configured || c.used
  );

  return {
    template: templateId,
    screens: evidenced.map((c) => ({
      source: `TODO-${c.id}.png`,
      feature: c.id,
      headline: `TODO: headline for ${c.label}`,
      subheadline: `TODO: subheadline for ${c.label}`,
    })),
  };
}
