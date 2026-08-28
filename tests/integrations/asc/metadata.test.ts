import { describe, it, expect, vi } from "vitest";
import {
  validateMetadataTree,
  pushMetadataTree,
  findEditableVersion,
  listCategories,
  updateCategories,
  getAgeRating,
  updateAgeRating,
} from "../../../src/integrations/asc/metadata.js";

describe("ASC metadata validate", () => {
  it("runs asc metadata validate with the canonical flags", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "[]" });
    const result = await validateMetadataTree("/tmp/metadata", executor);
    expect(result).toEqual([]);
    expect(executor).toHaveBeenCalledWith("asc", [
      "metadata", "validate", "--dir", "/tmp/metadata", "--output", "json",
    ], {});
  });

  it("parses issues from stdout on non-zero validation exit", async () => {
    const executor = vi.fn().mockRejectedValue({
      stdout: JSON.stringify([{ path: "/tmp/metadata/app-info/en-US.json", message: "name is required" }]),
    });
    const result = await validateMetadataTree("/tmp/metadata", executor);
    expect(result[0]?.message).toBe("name is required");
  });
});

describe("ASC metadata push", () => {
  it("refuses to run without confirm", async () => {
    const executor = vi.fn();
    const result = await pushMetadataTree("app-1", "1.2.3", "/tmp/metadata", false, executor);
    expect(result.pushed).toBe(false);
    expect(executor).not.toHaveBeenCalled();
  });

  it("runs asc metadata push with the verified flags", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "{}" });
    const result = await pushMetadataTree("app-1", "1.2.3", "/tmp/metadata", true, executor, {
      platform: "IOS",
      allowDeletes: true,
    });
    expect(result.pushed).toBe(true);
    expect(executor).toHaveBeenCalledWith("asc", [
      "metadata", "push",
      "--app", "app-1",
      "--version", "1.2.3",
      "--dir", "/tmp/metadata",
      "--confirm",
      "--output", "json",
      "--platform", "IOS",
      "--allow-deletes",
    ], {});
  });

  it("surfaces failed action errors from asc metadata push output", async () => {
    const executor = vi.fn().mockRejectedValue({
      message: "Command failed",
      stdout: JSON.stringify({
        actions: [
          {
            status: "failed",
            error: "Attribute 'whatsNew' cannot be edited at this time",
          },
        ],
      }),
    });
    const result = await pushMetadataTree("app-1", "1.2.3", "/tmp/metadata", true, executor);
    expect(result).toEqual({
      pushed: false,
      detail: "Failed to push iOS metadata — Attribute 'whatsNew' cannot be edited at this time",
    });
  });
});

describe("ASC metadata categories", () => {
  it("lists categories and filters by platforms from attributes", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: [
          { id: "GAMES_ACTION", type: "appCategories", attributes: { platforms: ["IOS"] } },
          { id: "BUSINESS", type: "appCategories", attributes: { platforms: ["MAC_OS"] } },
        ],
      }),
    });
    const result = await listCategories("IOS", executor);
    expect(result).toEqual([{ id: "GAMES_ACTION", platforms: ["IOS"] }]);
    expect(executor).toHaveBeenCalledWith("asc", [
      "categories", "list", "--paginate", "--output", "json",
    ], {});
  });

  it("updates categories keyed by app id", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    const result = await updateCategories("6805747041", {
      primaryCategory: "GAMES_ACTION",
      secondaryCategory: "EDUCATION",
    }, executor);
    expect(result.updated).toBe(true);
    expect(executor).toHaveBeenCalledWith("asc", [
      "categories", "set", "--app", "6805747041",
      "--primary", "GAMES_ACTION",
      "--secondary", "EDUCATION",
    ], {});
  });
});

describe("ASC metadata age rating", () => {
  it("reads the single-object age-rating response and flattens attributes", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: {
          id: "decl-1",
          type: "ageRatingDeclarations",
          attributes: {
            advertising: false,
            socialMedia: true,
            ageRatingOverrideV2: "THIRTEEN_PLUS",
          },
        },
      }),
    });
    const result = await getAgeRating("6805747041", executor);
    expect(result.declarationId).toBe("decl-1");
    expect(result.ageRating).toMatchObject({
      id: "decl-1",
      advertising: false,
      socialMedia: true,
      ageRatingOverrideV2: "THIRTEEN_PLUS",
    });
  });

  it("edits the declaration using the real kebab-case flags", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    const result = await updateAgeRating({
      declarationId: "decl-1",
    }, {
      healthOrWellnessTopics: false,
      alcoholTobaccoDrugUse: "NONE",
      socialMedia: true,
      socialMediaAgeRestricted: false,
      sexualContentGraphicNudity: "INFREQUENT_OR_MILD",
      ageRatingOverrideV2: "THIRTEEN_PLUS",
      developerAgeRatingInfoUrl: "https://example.com/age-rating",
    }, executor);
    expect(result.updated).toBe(true);
    expect(executor).toHaveBeenCalledWith("asc", [
      "age-rating", "edit",
      "--id", "decl-1",
      "--health-or-wellness-topics", "false",
      "--social-media", "true",
      "--social-media-age-restricted", "false",
      "--alcohol-tobacco-drug-use", "NONE",
      "--sexual-content-graphic-nudity", "INFREQUENT_OR_MILD",
      "--age-rating-override-v2", "THIRTEEN_PLUS",
      "--developer-age-rating-info-url", "https://example.com/age-rating",
    ], {});
  });
});

describe("ASC editable version lookup", () => {
  it("filters versions by real attributes and returns the human-readable version string", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        data: [
          {
            id: "ver-1",
            type: "appStoreVersions",
            attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "2.0.0" },
          },
        ],
      }),
    });
    const result = await findEditableVersion("6805747041", executor);
    expect(result).toEqual({
      found: true,
      versionId: "ver-1",
      versionString: "2.0.0",
      detail: "Found editable version 2.0.0 in state PREPARE_FOR_SUBMISSION",
    });
    expect(executor).toHaveBeenCalledWith("asc", [
      "versions", "list",
      "--app", "6805747041",
      "--state", "DEVELOPER_REJECTED,MISSING_EXPORT_COMPLIANCE,PREPARE_FOR_SUBMISSION,READY_FOR_REVIEW,REJECTED,REMOVED_FROM_SALE,WAITING_FOR_REVIEW",
      "--paginate",
      "--output", "json",
    ], {});
  });
});
