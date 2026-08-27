import { describe, it, expect } from "vitest";
import { slugifyTitle, screenshotFilename } from "../../src/screenshots/slug.js";

describe("slugifyTitle", () => {
  it("lowercases and hyphenates a normal headline", () => {
    expect(slugifyTitle("See it clearly")).toBe("see-it-clearly");
  });

  it("strips embedded HTML like <br> and accent spans", () => {
    expect(slugifyTitle("Never miss<br>a beat")).toBe("never-miss-a-beat");
  });

  it("returns empty string for input with no alphanumerics", () => {
    expect(slugifyTitle("★★★")).toBe("");
    expect(slugifyTitle("")).toBe("");
  });

  it("caps length so a pathologically long headline can never overflow filesystem limits", () => {
    const longHeadline = "This headline is absurdly long ".repeat(20);
    const slug = slugifyTitle(longHeadline);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("screenshotFilename", () => {
  it("builds a flat, unique, headline-derived filename", () => {
    expect(screenshotFilename("Math Made Fun", 1)).toBe("math-made-fun-1.png");
  });

  it("falls back to unknown-title when the headline has no usable slug", () => {
    expect(screenshotFilename("", 3)).toBe("unknown-title-3.png");
    expect(screenshotFilename("🎉🎉🎉", 2)).toBe("unknown-title-2.png");
  });

  it("stays unique across duplicate headlines via the index suffix", () => {
    expect(screenshotFilename("Same Title", 1)).not.toBe(screenshotFilename("Same Title", 2));
  });
});
