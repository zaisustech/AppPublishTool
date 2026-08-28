import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";
import { unwrapAscList, unwrapAscSingle } from "./response.js";

export type { AscCommandExecutor };

export interface AppInfoLocalization {
  id: string;
  locale: string;
  name?: string;
  subtitle?: string;
  privacyPolicyUrl?: string;
}

export interface VersionLocalization {
  id: string;
  locale: string;
  whatsNew?: string;
  description?: string;
  keywords?: string;
  marketingUrl?: string;
  supportUrl?: string;
  promotionalText?: string;
}

export interface AscCategory {
  id: string;
  name: string;
}

export interface FindEditableVersionResult {
  found: boolean;
  versionId?: string;
  versionString?: string;
  detail?: string;
}

export interface FindAppInfoResult {
  found: boolean;
  appInfoId?: string;
  detail?: string;
}

/**
 * Looks up the AppInfo record ID for a given App ID via `asc app-infos list`.
 * The AppInfo ID is a distinct resource ID from the App ID itself (an App has
 * one AppInfo record) — required by every category/age-rating/App-Info-
 * Localization operation in this module, none of which accept an App ID directly.
 */
export async function findAppInfo(
  appId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<FindAppInfoResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["app-infos", "list", "--app-id", appId, "--output", "json"],
      {}
    );
    const appInfos = unwrapAscList<{ id?: string }>(JSON.parse(stdout));
    const appInfo = appInfos[0];
    if (appInfo?.id) {
      return { found: true, appInfoId: appInfo.id, detail: `Found AppInfo ${appInfo.id} for app ${appId}` };
    }
    return { found: false, detail: `No AppInfo record found for app ${appId}` };
  } catch (err) {
    return { found: false, detail: `Failed to query app infos: ${(err as Error).message}` };
  }
}

const EDITABLE_STATES = new Set([
  "DEVELOPER_REJECTED",
  "MISSING_EXPORT_COMPLIANCE",
  "PREPARE_FOR_SUBMISSION",
  "READY_FOR_REVIEW",
  "REJECTED",
  "REMOVED_FROM_SALE",
  "WAITING_FOR_REVIEW",
]);

export async function listAppInfoLocalizations(
  appInfoId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AppInfoLocalization[]> {
  const { stdout } = await executor(
    "asc",
    ["app-info-localizations", "list", "--app-info-id", appInfoId, "--output", "json"],
    {}
  );
  return unwrapAscList<AppInfoLocalization>(JSON.parse(stdout));
}

export async function createAppInfoLocalization(
  appInfoId: string,
  locale: string,
  appInfo: { name: string; subtitle?: string; privacyPolicyUrl?: string },
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ created: boolean; localizationId?: string; detail?: string }> {
  const args = [
    "app-info-localizations", "create",
    "--app-info-id", appInfoId,
    "--locale", locale,
    "--name", appInfo.name,
  ];
  if (appInfo.subtitle) args.push("--subtitle", appInfo.subtitle);
  if (appInfo.privacyPolicyUrl) args.push("--privacy-policy-url", appInfo.privacyPolicyUrl);

  try {
    const { stdout } = await executor("asc", args, {});
    const record = unwrapAscSingle<{ id?: string }>(JSON.parse(stdout));
    return { created: true, localizationId: record?.id, detail: `App info localization created for ${locale}` };
  } catch (err) {
    return { created: false, detail: `Failed to create app info localization: ${(err as Error).message}` };
  }
}

export async function updateAppInfoLocalization(
  localizationId: string,
  appInfo: { name?: string; subtitle?: string; privacyPolicyUrl?: string },
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const args = ["app-info-localizations", "update", "--localization-id", localizationId];
  if (appInfo.name !== undefined) args.push("--name", appInfo.name);
  if (appInfo.subtitle !== undefined) args.push("--subtitle", appInfo.subtitle);
  if (appInfo.privacyPolicyUrl !== undefined) args.push("--privacy-policy-url", appInfo.privacyPolicyUrl);

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `App info localization ${localizationId} updated` };
  } catch (err) {
    return { updated: false, detail: `Failed to update app info localization: ${(err as Error).message}` };
  }
}

export async function findEditableVersion(
  appId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<FindEditableVersionResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["versions", "list", "--app-id", appId, "--output", "json"],
      {}
    );
    const versions = unwrapAscList<{
      id?: string;
      state?: string;
      version?: string;
    }>(JSON.parse(stdout));
    const editable = versions.find((v) => v.state && EDITABLE_STATES.has(v.state));
    if (editable) {
      return {
        found: true,
        versionId: editable.id,
        versionString: editable.version,
        detail: `Found editable version ${editable.version ?? editable.id} in state ${editable.state}`,
      };
    }
    return { found: false, detail: `No editable version found for app ${appId}` };
  } catch (err) {
    return { found: false, detail: `Failed to query versions: ${(err as Error).message}` };
  }
}

export async function listVersionLocalizations(
  versionId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<VersionLocalization[]> {
  const { stdout } = await executor(
    "asc",
    ["version-localizations", "list", "--version-id", versionId, "--output", "json"],
    {}
  );
  return unwrapAscList<VersionLocalization>(JSON.parse(stdout));
}

export async function createVersionLocalization(
  versionId: string,
  locale: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ created: boolean; localizationId?: string; detail?: string }> {
  try {
    const { stdout } = await executor(
      "asc",
      ["version-localizations", "create", "--version-id", versionId, "--locale", locale],
      {}
    );
    const record = unwrapAscSingle<{ id?: string }>(JSON.parse(stdout));
    return { created: true, localizationId: record?.id, detail: `Version localization created for ${locale}` };
  } catch (err) {
    return { created: false, detail: `Failed to create version localization: ${(err as Error).message}` };
  }
}

export async function updateVersionLocalization(
  localizationId: string,
  versionInfo: {
    whatsNew?: string;
    description?: string;
    keywords?: string;
    marketingUrl?: string;
    supportUrl?: string;
    promotionalText?: string;
  },
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const args = ["version-localizations", "update", "--localization-id", localizationId];
  if (versionInfo.whatsNew !== undefined) args.push("--whats-new", versionInfo.whatsNew);
  if (versionInfo.description !== undefined) args.push("--description", versionInfo.description);
  if (versionInfo.keywords !== undefined) args.push("--keywords", versionInfo.keywords);
  if (versionInfo.marketingUrl !== undefined) args.push("--marketing-url", versionInfo.marketingUrl);
  if (versionInfo.supportUrl !== undefined) args.push("--support-url", versionInfo.supportUrl);
  if (versionInfo.promotionalText !== undefined) args.push("--promotional-text", versionInfo.promotionalText);

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `Version localization ${localizationId} updated` };
  } catch (err) {
    return { updated: false, detail: `Failed to update version localization: ${(err as Error).message}` };
  }
}

export async function listCategories(
  platform: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<Array<{ id?: string; platform?: string; name?: string }>> {
  const { stdout } = await executor(
    "asc",
    ["app-categories", "list", "--platform", platform, "--output", "json"],
    {}
  );
  return unwrapAscList<{ id?: string; platform?: string; name?: string }>(JSON.parse(stdout));
}

export async function updateCategories(
  appInfoId: string,
  categories: Record<string, string>,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const FIELD_MAP: Record<string, string> = {
    primaryCategory: "--primary-category",
    primarySubcategoryOne: "--primary-subcategory-one",
    primarySubcategoryTwo: "--primary-subcategory-two",
    secondaryCategory: "--secondary-category",
    secondarySubcategoryOne: "--secondary-subcategory-one",
    secondarySubcategoryTwo: "--secondary-subcategory-two",
  };

  const args = ["app-infos", "update", "--app-info-id", appInfoId];
  for (const [camelKey, flag] of Object.entries(FIELD_MAP)) {
    if (categories[camelKey] !== undefined) {
      args.push(flag, categories[camelKey]);
    }
  }

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `Categories updated for app info ${appInfoId}` };
  } catch (err) {
    return { updated: false, detail: `Failed to update categories: ${(err as Error).message}` };
  }
}

export async function getAgeRating(
  appInfoId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ declarationId?: string; ageRating?: Record<string, unknown>; detail?: string }> {
  try {
    const { stdout } = await executor(
      "asc",
      ["age-rating", "get", "--app-info-id", appInfoId, "--output", "json"],
      {}
    );
    // Real response shape (data[0].id is the declaration ID; the rest of the
    // record is the declaration's current field values):
    // { "data": [{ "id": "decl-...", "appInfoId": "...", "isAdvertising": false, ... }] }
    const record = unwrapAscSingle<{ id?: string } & Record<string, unknown>>(JSON.parse(stdout));
    return { declarationId: record?.id, ageRating: record, detail: `Age rating retrieved for ${appInfoId}` };
  } catch (err) {
    return { detail: `Failed to get age rating: ${(err as Error).message}` };
  }
}

// The real, confirmed `asc age-rating update` flag set (25 fields total,
// verified against tddworks/asc-cli's docs/features/age-rating.md):
// 9 boolean content flags, 13 intensity-enum flags, 3 regional/override flags.
const AGE_RATING_FIELD_MAP: Record<string, string> = {
  // Boolean content flags
  advertising: "--advertising",
  gambling: "--gambling",
  healthOrWellness: "--health-or-wellness",
  lootBox: "--loot-box",
  messagingAndChat: "--messaging-and-chat",
  parentalControls: "--parental-controls",
  ageAssurance: "--age-assurance",
  unrestrictedWebAccess: "--unrestricted-web-access",
  userGeneratedContent: "--user-generated-content",
  // Intensity flags (NONE / INFREQUENT_OR_MILD / FREQUENT_OR_INTENSE, or
  // NONE / INFREQUENT / FREQUENT depending on the field)
  alcoholTobaccoDrugs: "--alcohol-tobacco-drugs",
  contests: "--contests",
  gamblingSimulated: "--gambling-simulated",
  gunsWeapons: "--guns-weapons",
  medicalTreatment: "--medical-treatment",
  profanity: "--profanity",
  sexualContentGraphic: "--sexual-content-graphic",
  sexualContent: "--sexual-content",
  horrorFear: "--horror-fear",
  matureSuggestive: "--mature-suggestive",
  violenceCartoon: "--violence-cartoon",
  violenceRealisticProlonged: "--violence-realistic-prolonged",
  violenceRealistic: "--violence-realistic",
  // Regional/override flags
  kidsAgeBand: "--kids-age-band",
  ageRatingOverride: "--age-rating-override",
  koreaAgeRatingOverride: "--korea-age-rating-override",
};

export async function updateAgeRating(
  declarationId: string,
  ageRating: Record<string, unknown>,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const FIELD_MAP = AGE_RATING_FIELD_MAP;

  const args = ["age-rating", "update", "--declaration-id", declarationId];
  for (const [key, flag] of Object.entries(FIELD_MAP)) {
    if (ageRating[key] !== undefined) {
      args.push(flag, String(ageRating[key]));
    }
  }

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `Age rating updated for declaration ${declarationId}` };
  } catch (err) {
    return { updated: false, detail: `Failed to update age rating: ${(err as Error).message}` };
  }
}
