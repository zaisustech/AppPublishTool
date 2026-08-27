import { describe, it, expect } from "vitest";
import { planScreenshots } from "../../src/screenshots/planning.js";
import { validateManifestSchema } from "../../src/screenshots/manifestValidation.js";
import { AppFacts } from "../../src/state/appFacts.js";
import { ScreenshotManifest } from "../../src/screenshots/types.js";

function makeAppFacts(capabilities: AppFacts["capabilities"]): AppFacts {
  return {
    schemaVersion: 1,
    project: { type: "expo", name: "Test App" },
    platforms: {},
    capabilities,
    privacy: {},
    analysis: { understandingScore: 80 },
    blockers: [],
    conflicts: [],
    storeResources: [],
  };
}

describe("planScreenshots", () => {
  it("accepts a screen whose source was captured and whose feature is evidenced", () => {
    const draft: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "home.png", feature: "camera", headline: "Snap it", subheadline: "Right from the app" }],
    };
    const appFacts = makeAppFacts([
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ]);

    const { manifest, rejected } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });

    expect(manifest.screens).toHaveLength(1);
    expect(manifest.screens[0].source).toBe("home.png");
    expect(rejected).toEqual([]);
  });

  it("rejects a screen whose source was never captured", () => {
    const draft: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "never-captured.png", feature: "camera", headline: "Snap it", subheadline: "S" }],
    };
    const appFacts = makeAppFacts([
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ]);

    const { manifest, rejected } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });

    expect(manifest.screens).toEqual([]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toContain("was not produced by screenshots capture");
  });

  it("rejects a screen headlining a feature with no supporting evidence", () => {
    const draft: ScreenshotManifest = {
      template: "bold-hero",
      screens: [
        { source: "home.png", feature: "offline-mode", headline: "Works offline", subheadline: "Even without wifi" },
      ],
    };
    const appFacts = makeAppFacts([]); // no capability evidence at all for "offline-mode"

    const { manifest, rejected } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });

    expect(manifest.screens).toEqual([]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toContain("no supporting evidence");
  });

  it("fills in a randomized gradientColors pair for an accepted screen that doesn't set its own", () => {
    const draft: ScreenshotManifest = {
      template: "bold-hero",
      screens: [{ source: "home.png", feature: "camera", headline: "Snap it", subheadline: "Right from the app" }],
    };
    const appFacts = makeAppFacts([
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ]);

    const { manifest } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });

    expect(manifest.screens[0].gradientColors).toHaveLength(2);
    expect(manifest.screens[0].gradientColors?.[0]).not.toBe(manifest.screens[0].gradientColors?.[1]);
  });

  it("never overwrites a screen's own explicit gradientColors", () => {
    const draft: ScreenshotManifest = {
      template: "bold-hero",
      screens: [
        {
          source: "home.png",
          feature: "camera",
          headline: "Snap it",
          subheadline: "Right from the app",
          gradientColors: ["#111111", "#222222"],
        },
      ],
    };
    const appFacts = makeAppFacts([
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ]);

    const { manifest } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });

    expect(manifest.screens[0].gradientColors).toEqual(["#111111", "#222222"]);
  });

  it("produces a manifest that validates against schemas/screenshot-manifest.schema.json", async () => {
    const draft: ScreenshotManifest = {
      template: "clean-minimal",
      screens: [{ source: "home.png", feature: "camera", headline: "Snap it", subheadline: "Right from the app" }],
    };
    const appFacts = makeAppFacts([
      { id: "camera", label: "Camera", installed: true, imported: true, configured: true, used: true, evidence: [] },
    ]);

    const { manifest } = planScreenshots({ draftManifest: draft, capturedFiles: ["home.png"], appFacts });
    const schemaResult = await validateManifestSchema(manifest);
    expect(schemaResult.valid).toBe(true);
  });
});
