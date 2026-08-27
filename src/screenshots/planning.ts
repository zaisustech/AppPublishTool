import { ScreenEntry, ScreenshotManifest, resolveScreenTemplate } from "./types.js";
import { AppFacts } from "../state/appFacts.js";
import { randomGradientColors } from "./gradient.js";

export interface PlanningInput {
  /** The AI/agent-authored draft manifest (PRD FR-9) — this module validates it, it does not invent copy. */
  draftManifest: ScreenshotManifest;
  /** Names of screenshots that `screenshots capture` actually produced. */
  capturedFiles: string[];
  /** Canonical app facts, used to confirm each screen's claimed feature is evidenced. */
  appFacts: AppFacts;
}

export interface RejectedScreen {
  screen: ScreenEntry;
  reason: string;
}

export interface PlanningResult {
  manifest: ScreenshotManifest;
  rejected: RejectedScreen[];
}

function hasCapabilityEvidence(appFacts: AppFacts, featureId: string): boolean {
  const capability = appFacts.capabilities.find((c) => c.id === featureId);
  if (!capability) return false;
  return capability.installed || capability.imported || capability.configured || capability.used;
}

/**
 * Validates a draft screenshot manifest: every screen must reference a real
 * captured screenshot, and every screen's claimed feature must be backed by
 * capability evidence in app-facts.json. Invalid screens are rejected (with a
 * reason) rather than silently dropped or passed through — the caller decides
 * what to do with `rejected` (e.g. surface it back to the AI to fix). Any
 * accepted screen without its own `gradientColors` gets a randomized pair
 * assigned here, written back into the manifest so it's visible and editable.
 */
export function planScreenshots(input: PlanningInput): PlanningResult {
  const capturedSet = new Set(input.capturedFiles);
  const accepted: ScreenEntry[] = [];
  const rejected: RejectedScreen[] = [];

  for (const screen of input.draftManifest.screens) {
    const missingSource = [screen.source, ...(screen.sources ?? [])].find((s) => !capturedSet.has(s));
    if (missingSource) {
      rejected.push({ screen, reason: `source "${missingSource}" was not produced by screenshots capture` });
      continue;
    }
    if (!hasCapabilityEvidence(input.appFacts, screen.feature)) {
      rejected.push({
        screen,
        reason: `feature "${screen.feature}" has no supporting evidence in .publisher/app-facts.json`,
      });
      continue;
    }
    if (screen.gradientColors) {
      accepted.push(screen);
    } else {
      const template = resolveScreenTemplate(input.draftManifest, screen);
      accepted.push({ ...screen, gradientColors: randomGradientColors(template?.theme ?? "light") });
    }
  }

  return {
    manifest: { template: input.draftManifest.template, screens: accepted },
    rejected,
  };
}
