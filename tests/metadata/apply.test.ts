import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runMetadataApply } from "../../src/metadata/apply.js";
import { useTempFixture } from "../helpers/tempFixture.js";
import type { MetadataPlanResult } from "../../src/metadata/plan.js";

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

function createMockPlan(overrides: Partial<MetadataPlanResult> = {}): MetadataPlanResult {
  return {
    versionString: "1.2.3",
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

describe("zapp metadata apply", () => {
  it("reports the new push-based iOS flow in dry-run mode without mutating", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const ascExecutor = vi.fn();
    const result = await runMetadataApply({
      root,
      appId: "6805747041",
      confirm: false,
      plan: createMockPlan(),
      ascExecutor,
    });

    expect(result.metadataPush).toEqual({
      pushed: true,
      detail: "Would push iOS metadata tree for version 1.2.3",
    });
    expect(result.executed).toEqual([]);
    expect(ascExecutor).not.toHaveBeenCalled();
  });

  it("pushes the canonical iOS metadata tree when confirm is true", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });

    const ascExecutor = vi.fn().mockResolvedValue({ stdout: "{}" });
    const result = await runMetadataApply({
      root,
      appId: "6805747041",
      confirm: true,
      plan: createMockPlan(),
      ascExecutor,
    });

    expect(result.metadataPush?.pushed).toBe(true);
    expect(result.executed).toContainEqual({
      scope: "ios-metadata",
      action: "PUSH",
      success: true,
      detail: "iOS metadata pushed successfully",
    });
    expect(ascExecutor).toHaveBeenCalledWith("asc", [
      "metadata", "push",
      "--app", "6805747041",
      "--version", "1.2.3",
      "--dir", path.join(root, "store", "ios", "metadata"),
      "--confirm",
      "--output", "json",
    ], {});
  });

  it("updates categories and age rating at the app level with app id based calls", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeMetadata(root, "1.2.3", "en-US", { name: "Test App" }, { whatsNew: "Bug fixes" });
    await writeCategories(root, { primaryCategory: "GAMES_ACTION" });
    await writeAgeRating(root, { socialMedia: true, ageRatingOverrideV2: "THIRTEEN_PLUS" });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "{}" })
      .mockResolvedValueOnce({ stdout: "" })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: {
            id: "decl-1",
            type: "ageRatingDeclarations",
            attributes: { socialMedia: false },
          },
        }),
      })
      .mockResolvedValueOnce({ stdout: "" });

    const result = await runMetadataApply({
      root,
      appId: "6805747041",
      confirm: true,
      plan: createMockPlan({
        categoriesFile: { primaryCategory: "GAMES_ACTION" },
        ageRatingFile: { socialMedia: true, ageRatingOverrideV2: "THIRTEEN_PLUS" },
      }),
      ascExecutor,
    });

    expect(result.categoriesApplied).toEqual({
      applied: true,
      detail: "Categories updated for app 6805747041",
    });
    expect(result.ageRatingApplied).toEqual({
      applied: true,
      detail: "Age rating updated for decl-1",
    });
    expect(ascExecutor).toHaveBeenNthCalledWith(2, "asc", [
      "categories", "set", "--app", "6805747041", "--primary", "GAMES_ACTION",
    ], {});
    expect(ascExecutor).toHaveBeenNthCalledWith(3, "asc", [
      "age-rating", "view", "--app", "6805747041", "--output", "json",
    ], {});
    expect(ascExecutor).toHaveBeenNthCalledWith(4, "asc", [
      "age-rating", "edit", "--id", "decl-1", "--social-media", "true", "--age-rating-override-v2", "THIRTEEN_PLUS",
    ], {});
  });

  it("reports missing iOS version metadata as a blocked push result", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const result = await runMetadataApply({
      root,
      appId: "6805747041",
      confirm: true,
      plan: createMockPlan({ versionString: null }),
      ascExecutor: vi.fn(),
    });

    expect(result.metadataPush).toEqual({
      pushed: false,
      detail: "No iOS version metadata directory found",
    });
  });
});
