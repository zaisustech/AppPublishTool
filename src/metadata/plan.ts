import { promises as fs } from "node:fs";
import path from "node:path";
import {
  listCategories,
  type AscCommandExecutor,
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
  gambling?: boolean;
  healthOrWellness?: boolean;
  lootBox?: boolean;
  messagingAndChat?: boolean;
  parentalControls?: boolean;
  ageAssurance?: boolean;
  unrestrictedWebAccess?: boolean;
  userGeneratedContent?: boolean;
  alcoholTobaccoDrugs?: string;
  contests?: string;
  gamblingSimulated?: string;
  gunsWeapons?: string;
  medicalTreatment?: string;
  profanity?: string;
  sexualContentGraphic?: string;
  sexualContent?: string;
  horrorFear?: string;
  matureSuggestive?: string;
  violenceCartoon?: string;
  violenceRealisticProlonged?: string;
  violenceRealistic?: string;
  kidsAgeBand?: string;
  ageRatingOverride?: string;
  koreaAgeRatingOverride?: string;
}

export interface LocaleValidation {
  locale: string;
  appInfoValid: boolean;
  appInfoErrors: string[];
  versionInfoValid: boolean;
  versionInfoErrors: string[];
}

export interface MetadataPlanResult {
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

function validateAppInfo(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (data === null || typeof data !== "object") {
    return { valid: false, errors: ["app-info.json must be a JSON object"] };
  }
  const obj = data as Record<string, unknown>;
  if (obj.name !== undefined && typeof obj.name !== "string") {
    errors.push("name must be a string");
  }
  if (obj.subtitle !== undefined && typeof obj.subtitle !== "string") {
    errors.push("subtitle must be a string");
  }
  if (obj.privacyPolicyUrl !== undefined && typeof obj.privacyPolicyUrl !== "string") {
    errors.push("privacyPolicyUrl must be a string");
  }
  return { valid: errors.length === 0, errors };
}

function validateVersionInfo(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (data === null || typeof data !== "object") {
    return { valid: false, errors: ["version-info.json must be a JSON object"] };
  }
  const obj = data as Record<string, unknown>;
  const stringFields = ["whatsNew", "description", "keywords", "marketingUrl", "supportUrl", "promotionalText"];
  for (const field of stringFields) {
    if (obj[field] !== undefined && typeof obj[field] !== "string") {
      errors.push(`${field} must be a string`);
    }
  }
  return { valid: errors.length === 0, errors };
}

function validateCategories(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (data === null || typeof data !== "object") {
    return { valid: false, errors: ["categories.json must be a JSON object"] };
  }
  const obj = data as Record<string, unknown>;
  const categoryFields = [
    "primaryCategory", "primarySubcategoryOne", "primarySubcategoryTwo",
    "secondaryCategory", "secondarySubcategoryOne", "secondarySubcategoryTwo",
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
    "advertising", "gambling", "healthOrWellness", "lootBox", "messagingAndChat",
    "parentalControls", "ageAssurance", "unrestrictedWebAccess", "userGeneratedContent",
  ];
  const stringFields = [
    "alcoholTobaccoDrugs", "contests", "gamblingSimulated", "gunsWeapons",
    "medicalTreatment", "profanity", "sexualContentGraphic", "sexualContent",
    "horrorFear", "matureSuggestive", "violenceCartoon", "violenceRealisticProlonged",
    "violenceRealistic", "kidsAgeBand", "ageRatingOverride", "koreaAgeRatingOverride",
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
  liveCategories: Array<{ id?: string; platform?: string; name?: string }>
): string[] {
  const errors: string[] = [];
  const validNames = new Set(liveCategories.map((c) => c.name).filter(Boolean));
  const categoryFields = [
    "primaryCategory", "primarySubcategoryOne", "primarySubcategoryTwo",
    "secondaryCategory", "secondarySubcategoryOne", "secondarySubcategoryTwo",
  ] as const;

  for (const field of categoryFields) {
    const value = categories[field];
    if (value !== undefined && !validNames.has(value)) {
      errors.push(`Invalid ${field}: "${value}" — not found in ASC category list`);
    }
  }
  return errors;
}

async function discoverLocales(metadataDir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(metadataDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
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

  const locales = await discoverLocales(metadataDir);
  const localeResults: LocaleValidation[] = [];

  for (const locale of locales) {
    const localeDir = path.join(metadataDir, locale);
    const appInfo = await readJson<AppInfoFile>(path.join(localeDir, "app-info.json"));
    const versionInfo = await readJson<VersionInfoFile>(path.join(localeDir, "version-info.json"));

    const appInfoResult = appInfo !== null
      ? validateAppInfo(appInfo)
      : { valid: false, errors: ["app-info.json not found"] };

    const versionInfoResult = versionInfo !== null
      ? validateVersionInfo(versionInfo)
      : { valid: false, errors: ["version-info.json not found"] };

    localeResults.push({
      locale,
      appInfoValid: appInfoResult.valid,
      appInfoErrors: appInfoResult.errors,
      versionInfoValid: versionInfoResult.valid,
      versionInfoErrors: versionInfoResult.errors,
    });
  }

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
      // Directory genuinely doesn't exist yet — no local Android metadata to
      // validate. This is the only case that should be silently skipped.
    }

    if (androidDirExists) {
      try {
        android = await validateAndroidMetadataTree(androidPackageName, androidMetadataDir, gpcExecutor);
      } catch (err) {
        // A real failure to run validation (gpc missing, auth failure, an
        // unparseable response) is NOT the same as "no metadata present" —
        // surface it rather than silently reporting android: null, which
        // would misleadingly look identical to "nothing to validate."
        android = [{ message: `Failed to validate Android metadata: ${(err as Error).message}` }];
      }
    }
  }

  const allLocaleValid = localeResults.every((l) => l.appInfoValid && l.versionInfoValid);
  const androidValid = android === null || android.length === 0;
  const valid = allLocaleValid && categoriesValid && ageRatingValid && androidValid;

  return {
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
