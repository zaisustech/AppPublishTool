import { describe, it, expect } from "vitest";
import { validateManifestSchema, validateManifestSources } from "../../src/screenshots/manifestValidation.js";
import { ScreenshotManifest } from "../../src/screenshots/types.js";

const validManifestForTemplate = (template: string): ScreenshotManifest => ({
  template,
  screens: [
    { source: "home.png", feature: "camera", headline: "Capture the moment", subheadline: "Right from your camera" },
  ],
});

describe("validateManifestSchema", () => {
  it("validates a fixture manifest for the bold-hero template", async () => {
    const result = await validateManifestSchema(validManifestForTemplate("bold-hero"));
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("validates a fixture manifest for the clean-minimal template, including optional fields", async () => {
    const manifest: ScreenshotManifest = {
      template: "clean-minimal",
      screens: [
        {
          source: "home.png",
          feature: "camera",
          headline: "Capture the moment",
          subheadline: "Right from your camera",
          bezelRotation: 5,
          screenshotFit: "cover",
          showStatusBar: true,
        },
      ],
    };
    const result = await validateManifestSchema(manifest);
    expect(result.valid).toBe(true);
  });

  it("rejects a manifest missing a required field", async () => {
    const result = await validateManifestSchema({ template: "bold-hero", screens: [{ source: "home.png" }] });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("validateManifestSources", () => {
  it("accepts a manifest whose sources were all captured", () => {
    const manifest = validManifestForTemplate("bold-hero");
    const result = validateManifestSources(manifest, ["home.png", "onboarding.png"]);
    expect(result.valid).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("rejects a manifest with a dangling source reference before render", () => {
    const manifest: ScreenshotManifest = {
      template: "bold-hero",
      screens: [
        { source: "home.png", feature: "camera", headline: "H", subheadline: "S" },
        { source: "does-not-exist.png", feature: "camera", headline: "H2", subheadline: "S2" },
      ],
    };
    const result = validateManifestSources(manifest, ["home.png"]);
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(["does-not-exist.png"]);
  });
});
