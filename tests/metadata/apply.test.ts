import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runMetadataApply } from "../../src/metadata/apply.js";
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

async function writeAndroidListing(root: string, packageName: string, locale: string, listing: unknown) {
  const localeDir = path.join(root, "store", "android", "metadata", packageName, locale);
  await fs.mkdir(localeDir, { recursive: true });
  await fs.writeFile(path.join(localeDir, "listing.json"), JSON.stringify(listing, null, 2));
}

function createMockPlan(overrides: Partial<MetadataPlanResult> = {}): MetadataPlanResult {
  return {
    locales: [],
    categoriesValid: true,
    categoryErrors: [],
    categoriesFile: null,
    ageRatingValid: true,
    ageRatingErrors: [],
    ageRatingFile: null,
    android: null,
    valid: true,
    ...overrides,
  };
}

function createAscExecutor() {
  return vi.fn()
    .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
    .mockResolvedValueOnce({ stdout: "[]" })  // findEditableVersion -> versions list
    .mockResolvedValueOnce({ stdout: "[]" }); // listVersionLocalizations
}

describe("zapp metadata apply", () => {
  it("with confirm: false reports decisions without mutating", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = createAscExecutor();
    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: false,
      plan,
      ascExecutor,
    });

    expect(result.executed).toHaveLength(0);
    expect(result.localeResolutions).toHaveLength(1);
    expect(result.localeResolutions[0].appInfo.action).toBe("CREATE");
    expect(result.localeResolutions[0].versionInfo.action).toBe("BLOCK");
  });

  it("with confirm: true creates App Info Localization for new locale", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })    // listAppInfoLocalizations (empty)
      .mockResolvedValueOnce({ stdout: "[]" })    // findEditableVersion (none found)
      .mockResolvedValueOnce({ stdout: '{"id":"new-loc-1"}' }); // createAppInfoLocalization

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    expect(result.executed).toHaveLength(1);
    expect(result.executed[0].resource).toBe("app-info-localization");
    expect(result.executed[0].action).toBe("CREATE");
  });

  it("with confirm: true updates existing App Info Localization", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: '[{"id":"existing-loc","locale":"en-US","name":"Old Name"}]' }) // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" })    // findEditableVersion (none found)
      .mockResolvedValueOnce({ stdout: "" });      // updateAppInfoLocalization

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    expect(result.executed).toHaveLength(1);
    expect(result.executed[0].resource).toBe("app-info-localization");
    expect(result.executed[0].action).toBe("REUSE");
  });

  it("blocks (never CREATEs) when listing existing App Info Localizations fails — a failed list is not the same as an empty one", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockRejectedValueOnce(new Error("ASC session expired")) // listAppInfoLocalizations fails
      .mockResolvedValueOnce({ stdout: "[]" }); // findEditableVersion (none found)

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    // Must NOT resolve to CREATE — that would risk a duplicate create against
    // a locale that might already exist but couldn't be confirmed.
    expect(result.localeResolutions[0].appInfo.action).toBe("BLOCK");
    expect(result.localeResolutions[0].appInfo.detail).toContain("Could not list");
    // No create/update call should have been attempted for app-info-localization.
    expect(result.executed.find((e) => e.resource === "app-info-localization")).toBeUndefined();
  });

  it("blocks (never CREATEs) when listing existing Version Localizations fails", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" }) // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: '[{"id":"ver-1","version":"1.0.0","state":"PREPARE_FOR_SUBMISSION"}]' }) // findEditableVersion
      .mockRejectedValueOnce(new Error("ASC session expired")); // listVersionLocalizations fails

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    expect(result.localeResolutions[0].versionInfo.action).toBe("BLOCK");
    expect(result.localeResolutions[0].versionInfo.detail).toContain("Could not list");
    expect(result.executed.find((e) => e.resource === "version-localization")).toBeUndefined();
  });

  it("does not call findEditableVersion (or require asc) when ascExecutor is not provided (Android-only projects)", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const plan = createMockPlan({ locales: [] });
    const gpcExecutor = vi.fn().mockResolvedValue({ stdout: "[]" });

    // No ascExecutor at all — an Android-only project should never need `asc`.
    const result = await runMetadataApply({
      root,
      appId: "",
      appInfoId: "",
      confirm: false,
      plan,
      gpcExecutor,
    });

    expect(result.editableVersion).toBeNull();
  });

  it("reports a clear failure (not a silent skip) when app-info.json has no name for a new locale", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    // No "name" field — required by `asc app-info-localizations create`.
    await writeMetadata(root, "en-US", { subtitle: "No name here" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" }); // findEditableVersion

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    const entry = result.executed.find((e) => e.resource === "app-info-localization");
    expect(entry).toBeDefined();
    expect(entry?.success).toBe(false);
    expect(entry?.detail).toContain("name");
    // Confirms it never called the create command with a missing/empty name.
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ");
      expect(args).not.toContain("app-info-localizations create");
    }
  });

  it("marks a failed create/update as success: false in the executed list", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" })  // findEditableVersion
      .mockRejectedValueOnce(new Error("ASC rejected the request")); // createAppInfoLocalization fails

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    const entry = result.executed.find((e) => e.resource === "app-info-localization");
    expect(entry?.success).toBe(false);
    expect(entry?.detail).toContain("Failed to create app info localization");
  });

  it("blocks Version Localization when no editable version exists", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" })  // findEditableVersion (none)
      .mockResolvedValueOnce({ stdout: '{"id":"new-loc"}' }); // createAppInfoLocalization

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    const versionResolution = result.localeResolutions[0].versionInfo;
    expect(versionResolution.action).toBe("BLOCK");
    expect(versionResolution.detail).toContain("No editable version");
    expect(result.editableVersion).toBeNull();
  });

  it("creates Version Localization when editable version exists", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })    // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: '[{"id":"ver-1","version":"1.0.0","state":"PREPARE_FOR_SUBMISSION"}]' }) // findEditableVersion
      .mockResolvedValueOnce({ stdout: "[]" })    // listVersionLocalizations
      .mockResolvedValueOnce({ stdout: '{"id":"new-loc"}' }) // createAppInfoLocalization
      .mockResolvedValueOnce({ stdout: '{"id":"new-ver-loc"}' }) // createVersionLocalization
      .mockResolvedValueOnce({ stdout: "" });      // updateVersionLocalization

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    const versionResolution = result.localeResolutions[0].versionInfo;
    expect(versionResolution.action).toBe("CREATE");
    // versionString must be the real human-readable version ("1.0.0"), not
    // the version ID duplicated — this is what distinguishes it from the ID.
    expect(result.editableVersion).toEqual({ id: "ver-1", versionString: "1.0.0" });
  });

  it("applies categories when confirm is true", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeCategories(root, { primaryCategory: "Games" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
      categoriesFile: { primaryCategory: "Games" },
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })    // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" })    // findEditableVersion
      .mockResolvedValueOnce({ stdout: '[{"id":"6000","name":"Games"}]' }) // listCategories (defense in depth)
      .mockResolvedValueOnce({ stdout: "" })      // updateCategories
      .mockResolvedValueOnce({ stdout: '{"id":"new-loc"}' }) // createAppInfoLocalization
      .mockResolvedValueOnce({ stdout: '{"id":"new-ver-loc"}' }); // createVersionLocalization

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      ascExecutor,
    });

    expect(result.categoriesApplied).not.toBeNull();
    expect(result.categoriesApplied?.applied).toBe(true);
  });

  it("reports dry-run for categories without confirm", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const plan = createMockPlan({
      categoriesFile: { primaryCategory: "Games" },
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" }); // findEditableVersion

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: false,
      plan,
      ascExecutor,
    });

    expect(result.categoriesApplied).not.toBeNull();
    expect(result.categoriesApplied?.detail).toBe("Would update categories");
    expect(result.executed).toHaveLength(0);
  });

  it("makes zero mutating calls when confirm is false", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const plan = createMockPlan({
      locales: [{
        locale: "en-US",
        appInfoValid: true,
        appInfoErrors: [],
        versionInfoValid: true,
        versionInfoErrors: [],
      }],
      categoriesFile: { primaryCategory: "Games" },
    });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "[]" })  // listAppInfoLocalizations
      .mockResolvedValueOnce({ stdout: "[]" }); // findEditableVersion

    await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: false,
      plan,
      ascExecutor,
    });

    const mutatingWords = ["create", "update", "delete", "remove"];
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ").toLowerCase();
      for (const word of mutatingWords) {
        expect(args).not.toContain(word);
      }
    }
  });

  it("includes androidValidation and androidPush in result when plan has android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
      shortDescription: "A test app",
      fullDescription: "This is a test app",
    });

    const plan = createMockPlan({
      android: [],  // empty = no issues = valid
    });

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: false,
      plan,
    });

    expect(result.androidValidation).not.toBeNull();
    expect(result.androidValidation!.length).toBe(0);
    expect(result.androidPush).toBeNull();
  });

  it("android validation failure blocks push even with confirm", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const plan = createMockPlan({
      android: [
        { locale: "en-US", field: "title", message: "title must be a string" },
      ],
    });

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
    });

    expect(result.androidValidation).toHaveLength(1);
    expect(result.androidPush).not.toBeNull();
    expect(result.androidPush!.pushed).toBe(false);
    expect(result.androidPush!.detail).toContain("validation failed");
  });

  it("android push succeeds when validation passes and confirm is true", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeAndroidListing(root, "com.example.app", "en-US", {
      title: "Test App",
      shortDescription: "A test app",
      fullDescription: "This is a test app",
    });

    // Create app-facts.json with Android package name
    const factsDir = path.join(root, ".publisher");
    await fs.mkdir(factsDir, { recursive: true });
    await fs.writeFile(path.join(factsDir, "app-facts.json"), JSON.stringify({
      schemaVersion: 1,
      project: { type: "expo", name: "Test" },
      platforms: {
        android: {
          enabled: true,
          packageName: { value: "com.example.app", status: "VERIFIED", evidence: [] },
        },
      },
      capabilities: [],
      privacy: {},
      analysis: { understandingScore: 50 },
      blockers: [],
      conflicts: [],
      storeResources: [],
    }, null, 2));

    const plan = createMockPlan({
      android: [],  // empty = no issues = valid
    });

    const gpcExecutor = vi.fn().mockResolvedValueOnce({ stdout: "{}" });

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      gpcExecutor,
    });

    expect(result.androidPush).not.toBeNull();
    expect(result.androidPush!.pushed).toBe(true);
    expect(result.executed.some((e) => e.resource === "listings")).toBe(true);
  });

  it("reports a clear error (not a silent skip) when the Android metadata path exists but isn't a directory", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    // Create store/android/metadata/com.example.app as a FILE, not a directory.
    const metadataParent = path.join(root, "store", "android", "metadata");
    await fs.mkdir(metadataParent, { recursive: true });
    await fs.writeFile(path.join(metadataParent, "com.example.app"), "not a directory");

    const factsDir = path.join(root, ".publisher");
    await fs.mkdir(factsDir, { recursive: true });
    await fs.writeFile(path.join(factsDir, "app-facts.json"), JSON.stringify({
      schemaVersion: 1,
      project: { type: "expo", name: "Test" },
      platforms: {
        android: {
          enabled: true,
          packageName: { value: "com.example.app", status: "VERIFIED", evidence: [] },
        },
      },
      capabilities: [],
      privacy: {},
      analysis: { understandingScore: 50 },
      blockers: [],
      conflicts: [],
      storeResources: [],
    }, null, 2));

    const plan = createMockPlan({ android: [] });
    const gpcExecutor = vi.fn();

    const result = await runMetadataApply({
      root,
      appId: "app-123",
      appInfoId: "info-456",
      confirm: true,
      plan,
      gpcExecutor,
    });

    expect(result.androidPush).not.toBeNull();
    expect(result.androidPush!.pushed).toBe(false);
    expect(result.androidPush!.detail).toContain("not a directory");
    // Must be reported, not silently skipped.
    expect(result.executed.some((e) => e.resource === "listings" && !e.success)).toBe(true);
    // gpc metadata push must never have been attempted against a non-directory path.
    expect(gpcExecutor).not.toHaveBeenCalled();
  });
});
