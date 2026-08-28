import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";
import { unwrapAscFlatList, unwrapAscFlatSingle } from "./response.js";

export type { AscCommandExecutor };

export interface AscMetadataIssue {
  locale?: string;
  field?: string;
  message?: string;
  path?: string;
  [key: string]: unknown;
}

export interface AscPushResult {
  pushed: boolean;
  detail?: string;
}

export interface AscCategory {
  id: string;
  platforms: string[];
}

export interface FindEditableVersionResult {
  found: boolean;
  versionId?: string;
  versionString?: string;
  detail?: string;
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

const AGE_RATING_FIELD_MAP: Record<string, string> = {
  advertising: "--advertising",
  ageAssurance: "--age-assurance",
  gambling: "--gambling",
  healthOrWellnessTopics: "--health-or-wellness-topics",
  lootBox: "--loot-box",
  messagingAndChat: "--messaging-and-chat",
  parentalControls: "--parental-controls",
  socialMedia: "--social-media",
  socialMediaAgeRestricted: "--social-media-age-restricted",
  unrestrictedWebAccess: "--unrestricted-web-access",
  userGeneratedContent: "--user-generated-content",
  alcoholTobaccoDrugUse: "--alcohol-tobacco-drug-use",
  contests: "--contests",
  gamblingSimulated: "--gambling-simulated",
  gunsOrOtherWeapons: "--guns-or-other-weapons",
  horrorFear: "--horror-fear",
  matureSuggestive: "--mature-suggestive",
  medicalTreatment: "--medical-treatment",
  profanityHumor: "--profanity-humor",
  sexualContentGraphicNudity: "--sexual-content-graphic-nudity",
  sexualContentNudity: "--sexual-content-nudity",
  violenceCartoon: "--violence-cartoon",
  violenceRealistic: "--violence-realistic",
  violenceRealisticGraphic: "--violence-realistic-graphic",
  ageRatingOverride: "--age-rating-override",
  ageRatingOverrideV2: "--age-rating-override-v2",
  kidsAgeBand: "--kids-age-band",
  koreaAgeRatingOverride: "--korea-age-rating-override",
  developerAgeRatingInfoUrl: "--developer-age-rating-info-url",
};

function summarizeIssues(issues: AscMetadataIssue[]): string {
  return issues
    .map((issue) => issue.message ?? JSON.stringify(issue))
    .join("; ");
}

function summarizePushFailure(stdout: string): string | undefined {
  const parsed = JSON.parse(stdout) as
    | AscMetadataIssue[]
    | { issues?: AscMetadataIssue[]; actions?: Array<{ status?: string; error?: unknown }> };

  const issues = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray(parsed.issues)
      ? parsed.issues
      : [];
  if (issues.length > 0) {
    return `Failed to push iOS metadata — validation issues: ${summarizeIssues(issues)}`;
  }

  const actions = !Array.isArray(parsed) && parsed && typeof parsed === "object" && Array.isArray(parsed.actions)
    ? parsed.actions
    : [];
  const failures = actions
    .filter((action) => action.status === "failed" && action.error !== undefined)
    .map((action) => {
      if (typeof action.error === "string") return action.error;
      return JSON.stringify(action.error);
    });
  if (failures.length > 0) {
    return `Failed to push iOS metadata — ${failures.join("; ")}`;
  }

  return undefined;
}

export async function validateMetadataTree(
  dir: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscMetadataIssue[]> {
  const args = ["metadata", "validate", "--dir", dir, "--output", "json"];

  let stdout: string;
  try {
    ({ stdout } = await executor("asc", args, {}));
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (!capturedStdout) {
      throw err;
    }
    stdout = capturedStdout;
  }

  const parsed = JSON.parse(stdout);
  if (Array.isArray(parsed)) {
    return parsed as AscMetadataIssue[];
  }
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as { issues?: unknown }).issues)) {
    return (parsed as { issues: AscMetadataIssue[] }).issues;
  }
  return [];
}

export async function pushMetadataTree(
  appId: string,
  versionString: string,
  dir: string,
  confirm: boolean,
  executor: AscCommandExecutor = defaultAscCommandExecutor,
  opts?: { platform?: string; appInfoId?: string; allowDeletes?: boolean }
): Promise<AscPushResult> {
  if (!confirm) {
    return { pushed: false, detail: "Confirmation required to push iOS metadata" };
  }

  const args = [
    "metadata", "push",
    "--app", appId,
    "--version", versionString,
    "--dir", dir,
    "--confirm",
    "--output", "json",
  ];

  if (opts?.appInfoId) args.push("--app-info", opts.appInfoId);
  if (opts?.platform) args.push("--platform", opts.platform);
  if (opts?.allowDeletes) args.push("--allow-deletes");

  try {
    await executor("asc", args, {});
    return { pushed: true, detail: "iOS metadata pushed successfully" };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const detail = summarizePushFailure(capturedStdout);
        if (detail) {
          return { pushed: false, detail };
        }
      } catch {
        // Fall through to the generic error below.
      }
    }
    return { pushed: false, detail: `Failed to push iOS metadata: ${(err as Error).message}` };
  }
}

export async function listCategories(
  platform: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscCategory[]> {
  const { stdout } = await executor(
    "asc",
    ["categories", "list", "--paginate", "--output", "json"],
    {}
  );

  return unwrapAscFlatList<{ platforms?: string[] }>(JSON.parse(stdout))
    .filter((category) => category.id && Array.isArray(category.platforms) && category.platforms.includes(platform))
    .map((category) => ({
      id: category.id as string,
      platforms: category.platforms ?? [],
    }));
}

export async function updateCategories(
  appId: string,
  categories: Record<string, string>,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const fieldMap: Record<string, string> = {
    primaryCategory: "--primary",
    primarySubcategoryOne: "--primary-subcategory-one",
    primarySubcategoryTwo: "--primary-subcategory-two",
    secondaryCategory: "--secondary",
    secondarySubcategoryOne: "--secondary-subcategory-one",
    secondarySubcategoryTwo: "--secondary-subcategory-two",
  };

  const args = ["categories", "set", "--app", appId];
  for (const [key, flag] of Object.entries(fieldMap)) {
    if (categories[key] !== undefined) {
      args.push(flag, categories[key]);
    }
  }

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `Categories updated for app ${appId}` };
  } catch (err) {
    return { updated: false, detail: `Failed to update categories: ${(err as Error).message}` };
  }
}

export async function getAgeRating(
  appId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ declarationId?: string; ageRating?: Record<string, unknown>; detail?: string }> {
  try {
    const { stdout } = await executor(
      "asc",
      ["age-rating", "view", "--app", appId, "--output", "json"],
      {}
    );
    const record = unwrapAscFlatSingle<Record<string, unknown>>(JSON.parse(stdout));
    return {
      declarationId: record?.id,
      ageRating: record,
      detail: `Age rating retrieved for ${appId}`,
    };
  } catch (err) {
    return { detail: `Failed to get age rating: ${(err as Error).message}` };
  }
}

export async function updateAgeRating(
  target: { appId?: string; declarationId?: string },
  ageRating: Record<string, unknown>,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ updated: boolean; detail?: string }> {
  const args = ["age-rating", "edit"];
  if (target.declarationId) {
    args.push("--id", target.declarationId);
  } else if (target.appId) {
    args.push("--app", target.appId);
  } else {
    return { updated: false, detail: "Failed to update age rating: no appId or declarationId provided" };
  }

  for (const [key, flag] of Object.entries(AGE_RATING_FIELD_MAP)) {
    if (ageRating[key] !== undefined) {
      args.push(flag, String(ageRating[key]));
    }
  }

  try {
    await executor("asc", args, {});
    return { updated: true, detail: `Age rating updated for ${target.declarationId ?? target.appId}` };
  } catch (err) {
    return { updated: false, detail: `Failed to update age rating: ${(err as Error).message}` };
  }
}

export async function findEditableVersion(
  appId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<FindEditableVersionResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["versions", "list", "--app", appId, "--state", [...EDITABLE_STATES].join(","), "--paginate", "--output", "json"],
      {}
    );

    const versions = unwrapAscFlatList<{
      appStoreState?: string;
      versionString?: string;
    }>(JSON.parse(stdout));
    const editable = versions.find((version) => version.appStoreState && EDITABLE_STATES.has(version.appStoreState));

    if (editable) {
      return {
        found: true,
        versionId: editable.id,
        versionString: editable.versionString,
        detail: `Found editable version ${editable.versionString ?? editable.id} in state ${editable.appStoreState}`,
      };
    }

    return { found: false, detail: `No editable version found for app ${appId}` };
  } catch (err) {
    return { found: false, detail: `Failed to query versions: ${(err as Error).message}` };
  }
}
