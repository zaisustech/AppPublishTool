import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runMetadataPlan } from "../../src/metadata/plan.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function writeMetadata(root: string, versionString: string, locale: string, appInfo: unknown, versionInfo: unknown) {
  const appInfoDir = path.join(root, "store", "ios", "metadata", "app-info");
  const versionDir = path.join(root, "store", "ios", "metadata", "version", versionString);
  await fs.mkdir(appInfoDir, { recursive: true });
  await fs.mkdir(versionDir, { recursive: true });
  await fs.writeFile(path.join(appInfoDir, `${locale}.json`), JSON.stringify(appInfo, null, 2));
  await fs.writeFile(path.join(versionDir, `${locale}.json`), JSON.stringify(versionInfo, null, 2));
}

async function writeCategories(root: string, categories: unknown) {
  const dir = path.join(root, "store", "ios", "metadata");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "categories.json"), JSON.stringify(categories, null, 2));
}

async function writeAgeRating(root: string, ageRating: unknown) {
  const dir = path.join(root, "store", "ios", "metadata");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "age-rating.json"), JSON.stringify(ageRating, null, 2));
}

async function writeAndroidListing(root: string, packageName: string, locale: string, listing: unknown) {
  const localeDir = path.join(root, "store", "android", "metadata", packageName, locale);
  await fs.mkdir(localeDir, { recursive: true });
  await fs.writeFile(path.join(localeDir, "listing.json"), JSON.stringify(listing, null, 2));
}

describe("zapp metadata plan", () => {
  it("discovers the canonical iOS metadata tree and delegates validation to asc metadata validate", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const ascExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const report = await runMetadataPlan({ root, ascExecutor });

    expect(report.valid).toBe(true);
    expect(report.versionString).toBe("1.2.3");
    expect(report.locales).toEqual([{
      locale: "en-US",
      appInfoValid: true,
      appInfoErrors: [],
      versionInfoValid: true,
      versionInfoErrors: [],
    }]);
    expect(ascExecutor).toHaveBeenCalledWith("asc", [
      "metadata", "validate", "--dir", path.join(root, "store", "ios", "metadata"), "--output", "json",
    ], {});
  });

  it("maps asc validation issues back to app-info and version locale files", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const ascExecutor = vi.fn().mockRejectedValue({
      stdout: JSON.stringify([
        {
          path: `${path.join(root, "store", "ios", "metadata", "app-info", "en-US.json")}`,
          message: "name exceeds limit",
        },
        {
          path: `${path.join(root, "store", "ios", "metadata", "version", "1.2.3", "en-US.json")}`,
          message: "whatsNew exceeds limit",
        },
      ]),
    });

    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.valid).toBe(false);
    expect(report.locales[0]?.appInfoErrors).toContain("name exceeds limit");
    expect(report.locales[0]?.versionInfoErrors).toContain("whatsNew exceeds limit");
  });

  it("validates categories against live ASC category ids", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeCategories(root, { primaryCategory: "INVALID_CATEGORY" });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "GAMES_ACTION", type: "appCategories", attributes: { platforms: ["IOS"] } }],
        }),
      });

    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.categoriesValid).toBe(false);
    expect(report.categoryErrors).toContain('Invalid primaryCategory: "INVALID_CATEGORY" — not found in ASC category list');
  });

  it("validates the renamed age-rating fields", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAgeRating(root, {
      socialMedia: "yes",
      healthOrWellnessTopics: "no",
      ageRatingOverrideV2: false,
    });

    const ascExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.ageRatingValid).toBe(false);
    expect(report.ageRatingErrors).toContain("socialMedia must be a boolean");
    expect(report.ageRatingErrors).toContain("healthOrWellnessTopics must be a boolean");
    expect(report.ageRatingErrors).toContain("ageRatingOverrideV2 must be a string");
  });

  it("reports missing version metadata when the canonical version directory is absent", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const appInfoDir = path.join(root, "store", "ios", "metadata", "app-info");
    await fs.mkdir(appInfoDir, { recursive: true });
    await fs.writeFile(path.join(appInfoDir, "en-US.json"), JSON.stringify({ name: "Test App" }, null, 2));

    const ascExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.valid).toBe(false);
    expect(report.versionString).toBeNull();
    expect(report.locales[0]?.versionInfoErrors[0]).toContain("No version metadata directory found");
  });

  it("validates Android metadata independently when present", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
      shortDescription: "Short",
      fullDescription: "Long description",
    });

    const facts = {
      platforms: {
        android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } },
      },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    const ascExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const gpcExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const report = await runMetadataPlan({ root, appFacts: facts, ascExecutor, gpcExecutor });
    expect(report.android).toEqual([]);
  });
});
