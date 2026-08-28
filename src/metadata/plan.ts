import { promises as fs } from "node:fs";
import path from "node:path";
import {
  listCategories,
  validateMetadataTree as validateAscMetadataTree,
  type AscCommandExecutor,
  type AscMetadataIssue,
} from "../integrations/asc/metadata.js";
import {
  validateMetadataTree as validateAndroidMetadataTree,
  type GpcMetadataIssue,
} from "../integrations/gpc/metadata.js";
import { type GpcCommandExecutor } from "../integrations/gpc/toolCheck.js";
import { type AppFacts } from "../state/appFacts.js";

export interface AppInfoFile {
  name?: string;
  subtitle?: string;
  privacyPolicyUrl?: string;
  privacyChoicesUrl?: string;
  privacyPolicyText?: string;
}

export interface VersionInfoFile {
  whatsNew?: string;
  description?: string;
  keywords?: string;
  marketingUrl?: string;
  supportUrl?: string;
  promotionalText?: string;
}

export interface CategoriesFile {
  primaryCategory?: string;
  primarySubcategoryOne?: string;
  primarySubcategoryTwo?: string;
  secondaryCategory?: string;
  secondarySubcategoryOne?: string;
  secondarySubcategoryTwo?: string;
}

export interface AgeRatingFile {
  advertising?: boolean;
  ageAssurance?: boolean;
  gambling?: boolean;
  healthOrWellnessTopics?: boolean;
  lootBox?: boolean;
  messagingAndChat?: boolean;
  parentalControls?: boolean;
  socialMedia?: boolean;
  socialMediaAgeRestricted?: boolean;
  unrestrictedWebAccess?: boolean;
  userGeneratedContent?: boolean;
  alcoholTobaccoDrugUse?: string;
  contests?: string;
  gamblingSimulated?: string;
  gunsOrOtherWeapons?: string;
  horrorFear?: string;
  matureSuggestive?: string;
  medicalTreatment?: string;
  profanityHumor?: string;
  sexualContentGraphicNudity?: string;
  sexualContentNudity?: string;
  violenceCartoon?: string;
  violenceRealistic?: string;
  violenceRealisticGraphic?: string;
  ageRatingOverride?: string;
  ageRatingOverrideV2?: string;
  kidsAgeBand?: string;
  koreaAgeRatingOverride?: string;
  developerAgeRatingInfoUrl?: string;
}

export interface LocaleValidation {
  locale: string;
  appInfoValid: boolean;
  appInfoErrors: string[];
  versionInfoValid: boolean;
  versionInfoErrors: string[];
}

export interface MetadataPlanResult {
  versionString: string | null;
  locales: LocaleValidation[];
  categoriesValid: boolean;
  categoryErrors: string[];
  categoriesFile: CategoriesFile | null;
  ageRatingValid: boolean;
  ageRatingErrors: string[];
  ageRatingFile: AgeRatingFile | null;
  android: GpcMetadataIssue[] | null;
  valid: boolean;
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

function validateCategories(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (data === null || typeof data !== "object") {
    return { valid: false, errors: ["categories.json must be a JSON object"] };
  }
  const obj = data as Record<string, unknown>;
  const categoryFields = [
    "primaryCategory",
    "primarySubcategoryOne",
    "primarySubcategoryTwo",
    "secondaryCategory",
    "secondarySubcategoryOne",
    "secondarySubcategoryTwo",
  ];
  for (const field of categoryFields) {
    if (obj[field] !== undefined && typeof obj[field] !== "string") {
      errors.push(`${field} must be a string`);
    }
  }
  return { valid: errors.length === 0, errors };
}

function validateAgeRating(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (data === null || typeof data !== "object") {
    return { valid: false, errors: ["age-rating.json must be a JSON object"] };
  }
  const obj = data as Record<string, unknown>;
  const booleanFields = [
    "advertising",
    "ageAssurance",
    "gambling",
    "healthOrWellnessTopics",
    "lootBox",
    "messagingAndChat",
    "parentalControls",
    "socialMedia",
    "socialMediaAgeRestricted",
    "unrestrictedWebAccess",
    "userGeneratedContent",
  ];
  const stringFields = [
    "alcoholTobaccoDrugUse",
    "contests",
    "gamblingSimulated",
    "gunsOrOtherWeapons",
    "horrorFear",
    "matureSuggestive",
    "medicalTreatment",
    "profanityHumor",
    "sexualContentGraphicNudity",
    "sexualContentNudity",
    "violenceCartoon",
    "violenceRealistic",
    "violenceRealisticGraphic",
    "ageRatingOverride",
    "ageRatingOverrideV2",
    "kidsAgeBand",
    "koreaAgeRatingOverride",
    "developerAgeRatingInfoUrl",
  ];

  for (const field of booleanFields) {
    if (obj[field] !== undefined && typeof obj[field] !== "boolean") {
      errors.push(`${field} must be a boolean`);
    }
  }
  for (const field of stringFields) {
    if (obj[field] !== undefined && typeof obj[field] !== "string") {
      errors.push(`${field} must be a string`);
    }
  }
  return { valid: errors.length === 0, errors };
}

function validateCategoriesAgainstLive(
  categories: CategoriesFile,
  liveCategories: Array<{ id: string; platforms: string[] }>
): string[] {
  const errors: string[] = [];
  const validIds = new Set(liveCategories.map((category) => category.id));
  const categoryFields = [
    "primaryCategory",
    "primarySubcategoryOne",
    "primarySubcategoryTwo",
    "secondaryCategory",
    "secondarySubcategoryOne",
    "secondarySubcategoryTwo",
  ] as const;

  for (const field of categoryFields) {
    const value = categories[field];
    if (value !== undefined && !validIds.has(value)) {
      errors.push(`Invalid ${field}: "${value}" — not found in ASC category list`);
    }
  }

  return errors;
}

async function listJsonBasenames(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name.replace(/\.json$/u, ""))
      .sort();
  } catch {
    return [];
  }
}

async function listVersionDirectories(versionRoot: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(versionRoot, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

async function discoverMetadataTree(metadataDir: string): Promise<{
  appInfoLocales: string[];
  locales: string[];
  versionLocales: string[];
  versionString: string | null;
  versionErrors: string[];
}> {
  const appInfoLocales = await listJsonBasenames(path.join(metadataDir, "app-info"));
  const versionDirs = await listVersionDirectories(path.join(metadataDir, "version"));

  if (versionDirs.length !== 1) {
    const versionErrors = versionDirs.length === 0
      ? ["No version metadata directory found under version/"]
      : [`Expected exactly one version metadata directory under version/, found: ${versionDirs.join(", ")}`];
    return {
      appInfoLocales,
      locales: appInfoLocales,
      versionLocales: [],
      versionString: null,
      versionErrors,
    };
  }

  const versionString = versionDirs[0];
  const versionLocales = await listJsonBasenames(path.join(metadataDir, "version", versionString));
  const locales = [...new Set([...appInfoLocales, ...versionLocales])].sort();

  return {
    appInfoLocales,
    locales,
    versionLocales,
    versionString,
    versionErrors: [],
  };
}

function issueMessage(issue: AscMetadataIssue): string {
  return issue.message ?? JSON.stringify(issue);
}

function issuePath(issue: AscMetadataIssue): string | null {
  const candidate = issue.path ?? issue.file ?? issue.source;
  return typeof candidate === "string" ? candidate : null;
}

function issueLocaleFromPath(filePath: string): string | null {
  const normalized = filePath.replace(/\\/gu, "/");
  const match = normalized.match(/\/(app-info|version\/[^/]+)\/([^/]+)\.json$/u);
  return match?.[2] ?? null;
}

function issueScopeFromPath(filePath: string): "appInfo" | "versionInfo" | null {
  const normalized = filePath.replace(/\\/gu, "/");
  if (normalized.includes("/app-info/")) return "appInfo";
  if (normalized.includes("/version/")) return "versionInfo";
  return null;
}

function collectIssueBuckets(
  issues: AscMetadataIssue[]
): Map<string, { appInfoErrors: string[]; versionInfoErrors: string[] }> {
  const buckets = new Map<string, { appInfoErrors: string[]; versionInfoErrors: string[] }>();

  for (const issue of issues) {
    const resolvedPath = issuePath(issue);
    const locale = typeof issue.locale === "string"
      ? issue.locale
      : resolvedPath
        ? issueLocaleFromPath(resolvedPath)
        : null;
    const scope = typeof issue.scope === "string"
      ? issue.scope === "app-info"
        ? "appInfo"
        : issue.scope === "version"
          ? "versionInfo"
          : null
      : resolvedPath
        ? issueScopeFromPath(resolvedPath)
        : null;

    if (!locale || !scope) continue;

    const bucket = buckets.get(locale) ?? { appInfoErrors: [], versionInfoErrors: [] };
    if (scope === "appInfo") bucket.appInfoErrors.push(issueMessage(issue));
    if (scope === "versionInfo") bucket.versionInfoErrors.push(issueMessage(issue));
    buckets.set(locale, bucket);
  }

  return buckets;
}

export interface MetadataPlanOptions {
  root: string;
  ascExecutor?: AscCommandExecutor;
  gpcExecutor?: GpcCommandExecutor;
  appFacts?: AppFacts | null;
}

export async function runMetadataPlan(options: MetadataPlanOptions): Promise<MetadataPlanResult> {
  const { root, ascExecutor, gpcExecutor, appFacts } = options;
  const metadataDir = path.join(root, "store", "ios", "metadata");
  const metadataTree = await discoverMetadataTree(metadataDir);

  let ascIssues: AscMetadataIssue[] = [];
  if (ascExecutor) {
    try {
      ascIssues = await validateAscMetadataTree(metadataDir, ascExecutor);
    } catch (err) {
      ascIssues = [{ message: `Failed to validate iOS metadata: ${(err as Error).message}` }];
    }
  }

  const issueBuckets = collectIssueBuckets(ascIssues);
  const locales = metadataTree.locales.length > 0
    ? metadataTree.locales
    : [...issueBuckets.keys()].sort();

  const localeResults: LocaleValidation[] = locales.map((locale) => {
    const bucket = issueBuckets.get(locale) ?? { appInfoErrors: [], versionInfoErrors: [] };
    const appInfoFileExists = metadataTree.appInfoLocales.includes(locale);
    const versionFileExists = metadataTree.versionString !== null
      && metadataTree.versionLocales.includes(locale);

    const appInfoErrors = [...bucket.appInfoErrors];
    const versionInfoErrors = [...bucket.versionInfoErrors];

    const appInfoValid = appInfoErrors.length === 0 && appInfoFileExists;
    const versionInfoValid = versionInfoErrors.length === 0 && versionFileExists && metadataTree.versionErrors.length === 0;

    return {
      locale,
      appInfoValid,
      appInfoErrors: appInfoValid ? appInfoErrors : appInfoErrors.length > 0 ? appInfoErrors : ["app-info JSON not found for locale"],
      versionInfoValid,
      versionInfoErrors: versionInfoValid
        ? versionInfoErrors
        : versionInfoErrors.length > 0
          ? versionInfoErrors
          : metadataTree.versionErrors.length > 0
            ? metadataTree.versionErrors
            : ["version JSON not found for locale"],
    };
  });

  const categoriesFile = await readJson<CategoriesFile>(path.join(metadataDir, "categories.json"));
  let categoryErrors: string[] = [];
  let categoriesValid = true;

  if (categoriesFile !== null) {
    const structuralResult = validateCategories(categoriesFile);
    if (!structuralResult.valid) {
      categoryErrors = structuralResult.errors;
      categoriesValid = false;
    } else if (ascExecutor) {
      try {
        const liveCategories = await listCategories("IOS", ascExecutor);
        const liveErrors = validateCategoriesAgainstLive(categoriesFile, liveCategories);
        if (liveErrors.length > 0) {
          categoryErrors = liveErrors;
          categoriesValid = false;
        }
      } catch (err) {
        categoryErrors = [`Failed to fetch live categories: ${(err as Error).message}`];
        categoriesValid = false;
      }
    }
  }

  const ageRatingFile = await readJson<AgeRatingFile>(path.join(metadataDir, "age-rating.json"));
  let ageRatingErrors: string[] = [];
  let ageRatingValid = true;

  if (ageRatingFile !== null) {
    const result = validateAgeRating(ageRatingFile);
    ageRatingErrors = result.errors;
    ageRatingValid = result.valid;
  }

  let android: GpcMetadataIssue[] | null = null;
  const androidPackageName = appFacts?.platforms.android?.packageName?.value;
  const androidMetadataDir = androidPackageName
    ? path.join(root, "store", "android", "metadata", androidPackageName)
    : null;

  if (androidMetadataDir && androidPackageName) {
    let androidDirExists = false;
    try {
      const stat = await fs.stat(androidMetadataDir);
      androidDirExists = stat.isDirectory();
    } catch {
      // No local Android metadata tree present.
    }

    if (androidDirExists) {
      try {
        android = await validateAndroidMetadataTree(androidPackageName, androidMetadataDir, gpcExecutor);
      } catch (err) {
        android = [{ message: `Failed to validate Android metadata: ${(err as Error).message}` }];
      }
    }
  }

  const allLocaleValid = localeResults.every((locale) => locale.appInfoValid && locale.versionInfoValid);
  const androidValid = android === null || android.length === 0;
  const valid = allLocaleValid && categoriesValid && ageRatingValid && androidValid;

  return {
    versionString: metadataTree.versionString,
    locales: localeResults,
    categoriesValid,
    categoryErrors,
    categoriesFile,
    ageRatingValid,
    ageRatingErrors,
    ageRatingFile,
    android,
    valid,
  };
}
