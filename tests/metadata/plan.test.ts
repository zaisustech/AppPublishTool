import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runMetadataPlan, type MetadataPlanResult } from "../../src/metadata/plan.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function writeMetadata(root: string, locale: string, appInfo: unknown, versionInfo: unknown) {
  const localeDir = path.join(root, "store", "ios", "metadata", locale);
  await fs.mkdir(localeDir, { recursive: true });
  await fs.writeFile(path.join(localeDir, "app-info.json"), JSON.stringify(appInfo, null, 2));
  await fs.writeFile(path.join(localeDir, "version-info.json"), JSON.stringify(versionInfo, null, 2));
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
  it("reports valid when all metadata files are correct", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeCategories(root, { primaryCategory: "Games" });
    await writeAgeRating(root, { advertising: false, contests: "NONE" });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(true);
    expect(report.locales).toHaveLength(1);
    expect(report.locales[0].locale).toBe("en-US");
    expect(report.locales[0].appInfoValid).toBe(true);
    expect(report.locales[0].versionInfoValid).toBe(true);
  });

  it("reports invalid when app-info.json has wrong types", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: 123 }, { whatsNew: "Bug fixes" });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(false);
    expect(report.locales[0].appInfoValid).toBe(false);
    expect(report.locales[0].appInfoErrors).toContain("name must be a string");
  });

  it("reports invalid when version-info.json has wrong types", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: 123 });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(false);
    expect(report.locales[0].versionInfoValid).toBe(false);
    expect(report.locales[0].versionInfoErrors).toContain("whatsNew must be a string");
  });

  it("reports missing files when locale directory exists but files are missing", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const localeDir = path.join(root, "store", "ios", "metadata", "en-US");
    await fs.mkdir(localeDir, { recursive: true });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(false);
    expect(report.locales[0].appInfoValid).toBe(false);
    expect(report.locales[0].appInfoErrors).toContain("app-info.json not found");
    expect(report.locales[0].versionInfoValid).toBe(false);
    expect(report.locales[0].versionInfoErrors).toContain("version-info.json not found");
  });

  it("validates categories against live ASC category list", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeCategories(root, { primaryCategory: "InvalidCategory" });

    const liveCategories = [
      { id: "6000", name: "Games" },
      { id: "6001", name: "Entertainment" },
    ];
    const ascExecutor = vi.fn().mockResolvedValueOnce({ stdout: JSON.stringify(liveCategories) });

    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.valid).toBe(false);
    expect(report.categoriesValid).toBe(false);
    expect(report.categoryErrors).toContain('Invalid primaryCategory: "InvalidCategory" — not found in ASC category list');
  });

  it("passes when categories match live ASC list", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeCategories(root, { primaryCategory: "Games" });

    const liveCategories = [
      { id: "6000", name: "Games" },
      { id: "6001", name: "Entertainment" },
    ];
    const ascExecutor = vi.fn().mockResolvedValueOnce({ stdout: JSON.stringify(liveCategories) });

    const report = await runMetadataPlan({ root, ascExecutor });
    expect(report.categoriesValid).toBe(true);
    expect(report.categoryErrors).toHaveLength(0);
  });

  it("validates age-rating.json schema", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeAgeRating(root, { advertising: "not-a-boolean", contests: 123 });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(false);
    expect(report.ageRatingValid).toBe(false);
    expect(report.ageRatingErrors).toContain("advertising must be a boolean");
    expect(report.ageRatingErrors).toContain("contests must be a string");
  });

  it("makes no mutating ASC calls", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeCategories(root, { primaryCategory: "Games" });

    const liveCategories = [{ id: "6000", name: "Games" }];
    const ascExecutor = vi.fn().mockResolvedValueOnce({ stdout: JSON.stringify(liveCategories) });

    await runMetadataPlan({ root, ascExecutor });

    const mutatingWords = ["create", "update", "delete", "remove"];
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ").toLowerCase();
      for (const word of mutatingWords) {
        expect(args).not.toContain(word);
      }
    }
  });

  it("handles multiple locales independently", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeMetadata(root, "fr-FR", { name: "App Test" }, { whatsNew: "Corrections de bugs" });

    const report = await runMetadataPlan({ root });
    expect(report.valid).toBe(true);
    expect(report.locales).toHaveLength(2);
    expect(report.locales.find((l) => l.locale === "en-US")).toBeDefined();
    expect(report.locales.find((l) => l.locale === "fr-FR")).toBeDefined();
  });

  it("returns android: null when no android package name in app-facts", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const report = await runMetadataPlan({ root });
    expect(report.android).toBeNull();
  });

  it("detects valid Android metadata when directory exists", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
      shortDescription: "A test app",
      fullDescription: "This is a test app for testing",
    });

    const facts = {
      platforms: { android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } } },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    // Mock gpc executor to return empty issues (valid)
    const gpcExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });

    const report = await runMetadataPlan({ root, appFacts: facts, gpcExecutor });
    expect(report.android).not.toBeNull();
    expect(report.android).toEqual([]);
  });

  it("reports invalid Android metadata when listing.json has wrong types", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: 123,
      shortDescription: "A test app",
      fullDescription: "This is a test app for testing",
    });

    const facts = {
      platforms: { android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } } },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    // Mock gpc executor to return issues
    const gpcExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([{ locale: "en-US", field: "title", message: "title must be a string" }]),
    });

    const report = await runMetadataPlan({ root, appFacts: facts, gpcExecutor });
    expect(report.android).not.toBeNull();
    expect(report.android).toHaveLength(1);
    expect(report.android![0].message).toContain("title must be a string");
  });

  it("reports invalid when Android listing.json is missing fields", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
    });

    const facts = {
      platforms: { android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } } },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    // Mock gpc executor to return issues
    const gpcExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([
        { locale: "en-US", field: "shortDescription", message: "shortDescription not found" },
        { locale: "en-US", field: "fullDescription", message: "fullDescription not found" },
      ]),
    });

    const report = await runMetadataPlan({ root, appFacts: facts, gpcExecutor });
    expect(report.android).not.toBeNull();
    expect(report.android).toHaveLength(2);
    expect(report.android![0].message).toContain("shortDescription");
    expect(report.android![1].message).toContain("fullDescription");
  });

  it("validates multiple Android locales independently", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
      shortDescription: "A test app",
      fullDescription: "This is a test app",
    });
    await writeAndroidListing(root, "com.example.app", "fr-FR", {
      title: "App Test",
      shortDescription: "Une app test",
      fullDescription: "Ceci est un app test",
    });

    const facts = {
      platforms: { android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } } },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    // Mock gpc executor to return empty issues (valid)
    const gpcExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });

    const report = await runMetadataPlan({ root, appFacts: facts, gpcExecutor });
    expect(report.android).not.toBeNull();
    expect(report.android).toEqual([]);
  });

  it("Android validation failure makes plan invalid even when iOS is valid", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: 123,
      shortDescription: "A test app",
      fullDescription: "This is a test app",
    });

    const facts = {
      platforms: { android: { enabled: true, packageName: { status: "VERIFIED" as const, value: "com.example.app" } } },
    } as Parameters<typeof runMetadataPlan>[0]["appFacts"];

    // Mock gpc executor to return issues
    const gpcExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([{ locale: "en-US", field: "title", message: "title must be a string" }]),
    });

    const report = await runMetadataPlan({ root, appFacts: facts, gpcExecutor });
    expect(report.valid).toBe(false);
    expect(report.android).toHaveLength(1);
    expect(report.android![0].message).toContain("title must be a string");
  });
});
