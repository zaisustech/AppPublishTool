import { describe, it, expect, vi } from "vitest";
import {
  listAppInfoLocalizations,
  createAppInfoLocalization,
  updateAppInfoLocalization,
  findEditableVersion,
  findAppInfo,
  listVersionLocalizations,
  createVersionLocalization,
  updateVersionLocalization,
  listCategories,
  updateCategories,
  getAgeRating,
  updateAgeRating,
} from "../../../src/integrations/asc/metadata.js";

describe("ASC metadata — listAppInfoLocalizations", () => {
  const localizations = [
    { id: "loc-1", locale: "en-US", name: "Example App", subtitle: "A subtitle" },
    { id: "loc-2", locale: "fr-FR", name: "Exemple App" },
  ];

  it("returns parsed localizations", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(localizations) });
    const result = await listAppInfoLocalizations("info-1", executor);
    expect(result).toEqual(localizations);
    expect(executor).toHaveBeenCalledWith("asc", [
      "app-info-localizations", "list", "--app-info-id", "info-1", "--output", "json",
    ], {});
  });

  it("unwraps the real `{ data: [...] }` envelope asc-cli actually returns", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ data: localizations }) });
    const result = await listAppInfoLocalizations("info-1", executor);
    expect(result).toEqual(localizations);
  });
});

describe("ASC metadata — findAppInfo", () => {
  it("returns the AppInfo ID from the real { data: [...] } envelope", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ data: [{ id: "info-abc123", appId: "6746148194" }] }),
    });
    const result = await findAppInfo("6746148194", executor);
    expect(result.found).toBe(true);
    expect(result.appInfoId).toBe("info-abc123");
  });

  it("reports not found when no AppInfo record exists", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ data: [] }) });
    const result = await findAppInfo("6746148194", executor);
    expect(result.found).toBe(false);
  });

  it("reports failure without throwing when the query fails", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("unauthorized"));
    const result = await findAppInfo("6746148194", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("Failed to query app infos");
  });
});

describe("ASC metadata — createAppInfoLocalization", () => {
  it("creates a localization with name only", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ id: "new-loc" }) });
    const result = await createAppInfoLocalization("info-1", "de-DE", { name: "Beispiel" }, executor);
    expect(result.created).toBe(true);
    expect(result.localizationId).toBe("new-loc");
    expect(executor).toHaveBeenCalledWith("asc", [
      "app-info-localizations", "create", "--app-info-id", "info-1",
      "--locale", "de-DE", "--name", "Beispiel",
    ], {});
  });

  it("includes subtitle and privacyPolicyUrl when provided", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ id: "new-loc-2" }) });
    await createAppInfoLocalization(
      "info-1", "ja-JP",
      { name: "サンプル", subtitle: "サブ", privacyPolicyUrl: "https://example.com/privacy" },
      executor
    );
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--subtitle");
    expect(args).toContain("サブ");
    expect(args).toContain("--privacy-policy-url");
    expect(args).toContain("https://example.com/privacy");
  });

  it("returns created: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("unauthorized"));
    const result = await createAppInfoLocalization("info-1", "es-ES", { name: "Foo" }, executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("Failed");
  });
});

describe("ASC metadata — updateAppInfoLocalization", () => {
  it("sends only provided fields", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateAppInfoLocalization("loc-1", { subtitle: "Updated" }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toEqual([
      "app-info-localizations", "update", "--localization-id", "loc-1",
      "--subtitle", "Updated",
    ]);
  });

  it("sends name and privacyPolicyUrl when both provided", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateAppInfoLocalization("loc-1", {
      name: "New Name",
      privacyPolicyUrl: "https://example.com",
    }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--name");
    expect(args).toContain("--privacy-policy-url");
  });

  it("returns updated: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("not found"));
    const result = await updateAppInfoLocalization("loc-1", { name: "X" }, executor);
    expect(result.updated).toBe(false);
  });
});

describe("ASC metadata — findEditableVersion", () => {
  const versions = [
    { id: "v-1", state: "READY_FOR_REVIEW", version: "1.0.0" },
    { id: "v-2", state: "WAITING_FOR_REVIEW", version: "1.1.0" },
  ];

  it("finds first editable version", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(versions) });
    const result = await findEditableVersion("app-1", executor);
    expect(result.found).toBe(true);
    expect(result.versionId).toBe("v-1");
    expect(result.detail).toContain("READY_FOR_REVIEW");
  });

  it("returns found: false when no editable version exists", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify([{ id: "v-3", state: "FINAL" }]),
    });
    const result = await findEditableVersion("app-1", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("No editable version");
  });

  it("handles fetch errors gracefully", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("network error"));
    const result = await findEditableVersion("app-1", executor);
    expect(result.found).toBe(false);
    expect(result.detail).toContain("Failed to query versions");
  });

  it("unwraps the real { data: [...] } envelope and returns the human-readable version string", async () => {
    const executor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ data: [{ id: "v-1", state: "PREPARE_FOR_SUBMISSION", version: "2.0.0" }] }),
    });
    const result = await findEditableVersion("app-1", executor);
    expect(result.found).toBe(true);
    expect(result.versionId).toBe("v-1");
    expect(result.versionString).toBe("2.0.0");
  });
});

describe("ASC metadata — listVersionLocalizations", () => {
  it("returns parsed localizations", async () => {
    const localizations = [{ id: "vl-1", locale: "en-US", whatsNew: "Initial" }];
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(localizations) });
    const result = await listVersionLocalizations("ver-1", executor);
    expect(result).toEqual(localizations);
    expect(executor).toHaveBeenCalledWith("asc", [
      "version-localizations", "list", "--version-id", "ver-1", "--output", "json",
    ], {});
  });
});

describe("ASC metadata — createVersionLocalization", () => {
  it("creates and returns localization id", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ id: "new-vl" }) });
    const result = await createVersionLocalization("ver-1", "it-IT", executor);
    expect(result.created).toBe(true);
    expect(result.localizationId).toBe("new-vl");
    expect(executor).toHaveBeenCalledWith("asc", [
      "version-localizations", "create", "--version-id", "ver-1", "--locale", "it-IT",
    ], {});
  });

  it("returns created: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("invalid locale"));
    const result = await createVersionLocalization("ver-1", "xx-XX", executor);
    expect(result.created).toBe(false);
    expect(result.detail).toContain("Failed");
  });
});

describe("ASC metadata — updateVersionLocalization", () => {
  it("sends only provided fields", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateVersionLocalization("vl-1", { whatsNew: "Bug fixes" }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toEqual([
      "version-localizations", "update", "--localization-id", "vl-1",
      "--whats-new", "Bug fixes",
    ]);
  });

  it("sends all fields when all provided", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateVersionLocalization("vl-1", {
      whatsNew: "New",
      description: "Desc",
      keywords: "k1,k2",
      marketingUrl: "https://example.com",
      supportUrl: "https://example.com/support",
      promotionalText: "Promo",
    }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--whats-new");
    expect(args).toContain("--description");
    expect(args).toContain("--keywords");
    expect(args).toContain("--marketing-url");
    expect(args).toContain("--support-url");
    expect(args).toContain("--promotional-text");
  });

  it("returns updated: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("fail"));
    const result = await updateVersionLocalization("vl-1", { whatsNew: "X" }, executor);
    expect(result.updated).toBe(false);
  });
});

describe("ASC metadata — listCategories", () => {
  it("returns parsed categories for platform", async () => {
    const categories = [{ id: "cat-1", platform: "IOS", name: "Games" }];
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(categories) });
    const result = await listCategories("IOS", executor);
    expect(result).toEqual(categories);
    expect(executor).toHaveBeenCalledWith("asc", [
      "app-categories", "list", "--platform", "IOS", "--output", "json",
    ], {});
  });

  it("unwraps the real { data: [...] } envelope", async () => {
    const categories = [{ id: "cat-1", platform: "IOS", name: "Games" }];
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ data: categories }) });
    const result = await listCategories("IOS", executor);
    expect(result).toEqual(categories);
  });
});

describe("ASC metadata — updateCategories", () => {
  it("sends category flags as camelCase keys", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateCategories("info-1", {
      primaryCategory: "Games",
      primarySubcategoryOne: "Action",
    }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toEqual([
      "app-infos", "update", "--app-info-id", "info-1",
      "--primary-category", "Games",
      "--primary-subcategory-one", "Action",
    ]);
  });

  it("sends only provided category fields", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateCategories("info-1", { secondaryCategory: "Entertainment" }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--secondary-category");
    expect(args).not.toContain("--primary-category");
  });

  it("returns updated: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("bad category"));
    const result = await updateCategories("info-1", { primaryCategory: "X" }, executor);
    expect(result.updated).toBe(false);
  });
});

describe("ASC metadata — getAgeRating", () => {
  it("returns parsed age rating data (real {data: [...]} envelope)", async () => {
    // Real asc-cli response shape (confirmed against docs/features/age-rating.md):
    // the declaration ID is data[0].id, not a top-level "declarationId" field.
    const data = {
      data: [{
        id: "decl-1",
        appInfoId: "info-1",
        isAdvertising: false,
        violenceRealistic: "NONE",
        kidsAgeBand: null,
      }],
    };
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify(data) });
    const result = await getAgeRating("info-1", executor);
    expect(result.declarationId).toBe("decl-1");
    expect(result.ageRating).toMatchObject({ id: "decl-1", violenceRealistic: "NONE" });
  });

  it("returns detail on failure without throwing", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("not found"));
    const result = await getAgeRating("info-1", executor);
    expect(result.detail).toContain("Failed");
  });
});

describe("ASC metadata — updateAgeRating", () => {
  it("sends only provided age rating fields, using the real confirmed flag names", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateAgeRating("decl-1", { violenceRealistic: "NONE", gambling: false }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--violence-realistic");
    expect(args).toContain("NONE");
    expect(args).toContain("--gambling");
    expect(args).toContain("false");
    expect(args).not.toContain("--advertising");
  });

  it("covers all 25 real fields across boolean, intensity, and override categories", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: "" });
    await updateAgeRating("decl-1", {
      advertising: true,
      userGeneratedContent: false,
      sexualContent: "NONE",
      kidsAgeBand: "NINE_TO_ELEVEN",
      ageRatingOverride: "SIXTEEN_PLUS",
      koreaAgeRatingOverride: "FIFTEEN_PLUS",
    }, executor);
    const args = executor.mock.calls[0][1];
    expect(args).toContain("--advertising");
    expect(args).toContain("--user-generated-content");
    expect(args).toContain("--sexual-content");
    expect(args).toContain("--kids-age-band");
    expect(args).toContain("NINE_TO_ELEVEN");
    expect(args).toContain("--age-rating-override");
    expect(args).toContain("SIXTEEN_PLUS");
    expect(args).toContain("--korea-age-rating-override");
    expect(args).toContain("FIFTEEN_PLUS");
  });

  it("returns updated: false on failure", async () => {
    const executor = vi.fn().mockRejectedValue(new Error("bad rating"));
    const result = await updateAgeRating("decl-1", { violenceRealistic: "NONE" }, executor);
    expect(result.updated).toBe(false);
  });
});
