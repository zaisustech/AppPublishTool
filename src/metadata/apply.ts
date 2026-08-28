import { promises as fs } from "node:fs";
import path from "node:path";
import {
  listAppInfoLocalizations,
  createAppInfoLocalization,
  updateAppInfoLocalization,
  findEditableVersion,
  listVersionLocalizations,
  createVersionLocalization,
  updateVersionLocalization,
  updateCategories,
  getAgeRating,
  updateAgeRating,
  type AscCommandExecutor,
  type AppInfoLocalization,
  type VersionLocalization,
} from "../integrations/asc/metadata.js";
import {
  validateMetadataTree as validateAndroidMetadataTree,
  pushMetadataTree,
  type GpcMetadataIssue,
  type GpcPushResult,
} from "../integrations/gpc/metadata.js";
import { type GpcCommandExecutor } from "../integrations/gpc/toolCheck.js";
import { type AppInfoFile, type VersionInfoFile, type MetadataPlanResult } from "./plan.js";

export interface LocaleResolution {
  locale: string;
  appInfo: { action: "REUSE" | "CREATE" | "BLOCK"; existingId?: string; detail: string };
  versionInfo: { action: "REUSE" | "CREATE" | "BLOCK"; existingId?: string; detail: string };
}

export interface MetadataApplyResult {
  plan: MetadataPlanResult;
  appId: string;
  appInfoId: string;
  editableVersion: { id: string; versionString: string } | null;
  localeResolutions: LocaleResolution[];
  categoriesApplied: { applied: boolean; detail: string } | null;
  ageRatingApplied: { applied: boolean; detail: string } | null;
  androidValidation: GpcMetadataIssue[] | null;
  androidPush: GpcPushResult | null;
  executed: Array<{ locale: string; resource: string; action: string; success: boolean; detail: string }>;
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const content = await fs.readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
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

function resolveAppInfoLocalization(
  locale: string,
  localAppInfo: AppInfoFile,
  existingLocalizations: AppInfoLocalization[],
  listFailed: boolean
): { action: "REUSE" | "CREATE" | "BLOCK"; existingId?: string; detail: string } {
  if (listFailed) {
    // We couldn't confirm whether a localization already exists — resolving
    // to CREATE here risks a duplicate create against the live ASC API.
    return { action: "BLOCK", detail: `Could not list existing App Info Localizations for ${locale} — skipping to avoid a duplicate create` };
  }
  const existing = existingLocalizations.find((l) => l.locale === locale);
  if (existing) {
    return { action: "REUSE", existingId: existing.id, detail: `App Info Localization exists for ${locale}` };
  }
  return { action: "CREATE", detail: `No App Info Localization for ${locale} — will create` };
}

function resolveVersionLocalization(
  locale: string,
  editableVersion: { id: string; versionString: string } | null,
  existingLocalizations: VersionLocalization[],
  listFailed: boolean
): { action: "REUSE" | "CREATE" | "BLOCK"; existingId?: string; detail: string } {
  if (!editableVersion) {
    return { action: "BLOCK", detail: "No editable version — Version Localization blocked" };
  }
  if (listFailed) {
    return { action: "BLOCK", detail: `Could not list existing Version Localizations for ${locale} — skipping to avoid a duplicate create` };
  }
  const existing = existingLocalizations.find((l) => l.locale === locale);
  if (existing) {
    return { action: "REUSE", existingId: existing.id, detail: `Version Localization exists for ${locale}` };
  }
  return { action: "CREATE", detail: `No Version Localization for ${locale} — will create` };
}

export interface MetadataApplyOptions {
  root: string;
  appId: string;
  appInfoId: string;
  confirm?: boolean;
  plan: MetadataPlanResult;
  ascExecutor?: AscCommandExecutor;
  gpcExecutor?: GpcCommandExecutor;
}

export async function runMetadataApply(options: MetadataApplyOptions): Promise<MetadataApplyResult> {
  const { root, appId, appInfoId, confirm = false, plan, ascExecutor, gpcExecutor } = options;
  const metadataDir = path.join(root, "store", "ios", "metadata");
  const executed: MetadataApplyResult["executed"] = [];

  // Read app facts for Android package name
  const { readAppFacts } = await import("../state/appFacts.js");
  const appFacts = await readAppFacts(root);

  const locales = await discoverLocales(metadataDir);

  let existingAppInfoLocalizations: AppInfoLocalization[] = [];
  let appInfoListFailed = false;
  if (ascExecutor) {
    try {
      existingAppInfoLocalizations = await listAppInfoLocalizations(appInfoId, ascExecutor);
    } catch {
      // A failed list is NOT the same as "no existing localizations" — treating
      // it that way would make every locale resolve to CREATE and risk a
      // duplicate create against the live ASC API. Track the failure instead
      // so resolution can BLOCK rather than guess.
      appInfoListFailed = true;
    }
  }

  let editableVersion: { id: string; versionString: string } | null = null;
  if (ascExecutor) {
    const findVersionResult = await findEditableVersion(appId, ascExecutor);
    if (findVersionResult.found && findVersionResult.versionId) {
      editableVersion = { id: findVersionResult.versionId, versionString: findVersionResult.versionString ?? findVersionResult.versionId };
    }
  }

  let existingVersionLocalizations: VersionLocalization[] = [];
  let versionListFailed = false;
  if (editableVersion && ascExecutor) {
    try {
      existingVersionLocalizations = await listVersionLocalizations(editableVersion.id, ascExecutor);
    } catch {
      versionListFailed = true;
    }
  }

  const localeResolutions: LocaleResolution[] = [];
  for (const locale of locales) {
    const localeDir = path.join(metadataDir, locale);
    const localAppInfo = await readJson<AppInfoFile>(path.join(localeDir, "app-info.json"));

    const appInfoResolution = resolveAppInfoLocalization(locale, localAppInfo ?? {}, existingAppInfoLocalizations, appInfoListFailed);
    const versionInfoResolution = resolveVersionLocalization(locale, editableVersion, existingVersionLocalizations, versionListFailed);

    localeResolutions.push({
      locale,
      appInfo: appInfoResolution,
      versionInfo: versionInfoResolution,
    });

    if (confirm && ascExecutor) {
      if (appInfoResolution.action === "CREATE") {
        if (localAppInfo?.name) {
          const result = await createAppInfoLocalization(appInfoId, locale, { name: localAppInfo.name, subtitle: localAppInfo.subtitle, privacyPolicyUrl: localAppInfo.privacyPolicyUrl }, ascExecutor);
          executed.push({ locale, resource: "app-info-localization", action: "CREATE", success: result.created, detail: result.detail ?? "Failed" });
        } else {
          // `asc app-info-localizations create` requires --name; without a local
          // name this locale's App Info Localization cannot be created — report
          // that explicitly rather than silently skipping it.
          executed.push({ locale, resource: "app-info-localization", action: "CREATE", success: false, detail: "Cannot create App Info Localization: app-info.json has no \"name\" (required)" });
        }
      } else if (appInfoResolution.action === "REUSE" && appInfoResolution.existingId && localAppInfo) {
        const result = await updateAppInfoLocalization(appInfoResolution.existingId, { name: localAppInfo.name, subtitle: localAppInfo.subtitle, privacyPolicyUrl: localAppInfo.privacyPolicyUrl }, ascExecutor);
        executed.push({ locale, resource: "app-info-localization", action: "REUSE", success: result.updated, detail: result.detail ?? "Failed" });
      }

      if (versionInfoResolution.action === "CREATE" && editableVersion) {
        const result = await createVersionLocalization(editableVersion.id, locale, ascExecutor);
        let updateSucceeded = true;
        if (result.created && result.localizationId) {
          const localVersionInfo = await readJson<VersionInfoFile>(path.join(localeDir, "version-info.json"));
          if (localVersionInfo) {
            const updateResult = await updateVersionLocalization(result.localizationId, localVersionInfo, ascExecutor);
            updateSucceeded = updateResult.updated;
          }
        }
        executed.push({ locale, resource: "version-localization", action: "CREATE", success: result.created && updateSucceeded, detail: result.detail ?? "Failed" });
      } else if (versionInfoResolution.action === "REUSE" && versionInfoResolution.existingId) {
        const localVersionInfo = await readJson<VersionInfoFile>(path.join(localeDir, "version-info.json"));
        if (localVersionInfo) {
          const result = await updateVersionLocalization(versionInfoResolution.existingId, localVersionInfo, ascExecutor);
          executed.push({ locale, resource: "version-localization", action: "REUSE", success: result.updated, detail: result.detail ?? "Failed" });
        }
      }
    }
  }

  let categoriesApplied: MetadataApplyResult["categoriesApplied"] = null;
  if (plan.categoriesFile && confirm && ascExecutor) {
    const categoriesRecord: Record<string, string> = {};
    for (const [key, value] of Object.entries(plan.categoriesFile)) {
      if (value !== undefined) categoriesRecord[key] = value;
    }
    const result = await updateCategories(appInfoId, categoriesRecord, ascExecutor);
    categoriesApplied = { applied: result.updated, detail: result.detail ?? "Failed" };
    executed.push({ locale: "app-level", resource: "categories", action: "UPDATE", success: result.updated, detail: result.detail ?? "Failed" });
  } else if (plan.categoriesFile) {
    categoriesApplied = { applied: true, detail: "Would update categories" };
  }

  let ageRatingApplied: MetadataApplyResult["ageRatingApplied"] = null;
  if (plan.ageRatingFile && confirm && ascExecutor) {
    const existing = await getAgeRating(appInfoId, ascExecutor);
    if (existing.declarationId) {
      const ageRatingRecord: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(plan.ageRatingFile)) {
        if (value !== undefined) ageRatingRecord[key] = value;
      }
      const result = await updateAgeRating(existing.declarationId, ageRatingRecord, ascExecutor);
      ageRatingApplied = { applied: result.updated, detail: result.detail ?? "Failed" };
      executed.push({ locale: "app-level", resource: "age-rating", action: "UPDATE", success: result.updated, detail: result.detail ?? "Failed" });
    } else {
      ageRatingApplied = { applied: false, detail: "No age rating declaration found on ASC" };
    }
  } else if (plan.ageRatingFile) {
    ageRatingApplied = { applied: true, detail: "Would update age rating" };
  }

  let androidValidation: GpcMetadataIssue[] | null = null;
  let androidPush: GpcPushResult | null = null;

  if (plan.android) {
    androidValidation = plan.android;

    if (confirm && plan.android.length === 0) {
      const androidPackageName = appFacts?.platforms.android?.packageName?.value;
      const metadataDir = androidPackageName
        ? path.join(root, "store", "android", "metadata", androidPackageName)
        : null;
      if (metadataDir && androidPackageName) {
        let statResult: Awaited<ReturnType<typeof fs.stat>> | null = null;
        try {
          statResult = await fs.stat(metadataDir);
        } catch {
          statResult = null;
        }

        if (statResult?.isDirectory()) {
          androidPush = await pushMetadataTree(androidPackageName, metadataDir, gpcExecutor);
          executed.push({
            locale: "android",
            resource: "listings",
            action: "PUSH",
            success: androidPush.pushed,
            detail: androidPush.detail ?? "push completed",
          });
        } else {
          // Either nothing exists at metadataDir, or something exists there
          // that isn't a directory (e.g. a stray file) — either way, report
          // it explicitly rather than silently skipping the push.
          const detail = statResult
            ? `Android metadata path exists but is not a directory: ${metadataDir}`
            : "Android metadata directory not found";
          androidPush = { pushed: false, detail };
          executed.push({
            locale: "android",
            resource: "listings",
            action: "PUSH",
            success: false,
            detail,
          });
        }
      }
    } else if (plan.android.length > 0) {
      androidPush = { pushed: false, detail: "Android metadata validation failed — push blocked" };
    }
  }

  return {
    plan,
    appId,
    appInfoId,
    editableVersion,
    localeResolutions,
    categoriesApplied,
    ageRatingApplied,
    androidValidation,
    androidPush,
    executed,
  };
}
