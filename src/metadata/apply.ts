import { promises as fs } from "node:fs";
import path from "node:path";
import {
  pushMetadataTree as pushAscMetadataTree,
  updateCategories,
  getAgeRating,
  updateAgeRating,
  type AscCommandExecutor,
  type AscPushResult,
} from "../integrations/asc/metadata.js";
import { applyPrivacy, type PrivacyApplyResult } from "../integrations/asc/privacy.js";
import {
  pushMetadataTree as pushAndroidMetadataTree,
  type GpcMetadataIssue,
  type GpcPushResult,
} from "../integrations/gpc/metadata.js";
import { type GpcCommandExecutor } from "../integrations/gpc/toolCheck.js";
import { type MetadataPlanResult } from "./plan.js";

export interface MetadataApplyResult {
  plan: MetadataPlanResult;
  appId: string;
  versionString: string | null;
  metadataPush: AscPushResult | null;
  categoriesApplied: { applied: boolean; detail: string } | null;
  ageRatingApplied: { applied: boolean; detail: string } | null;
  privacyApplied: PrivacyApplyResult | null;
  androidValidation: GpcMetadataIssue[] | null;
  androidPush: GpcPushResult | null;
  executed: Array<{ scope: string; action: string; success: boolean; detail: string }>;
}

export interface MetadataApplyOptions {
  root: string;
  appId: string;
  confirm?: boolean;
  plan: MetadataPlanResult;
  ascExecutor?: AscCommandExecutor;
  gpcExecutor?: GpcCommandExecutor;
}

export async function runMetadataApply(options: MetadataApplyOptions): Promise<MetadataApplyResult> {
  const { root, appId, confirm = false, plan, ascExecutor, gpcExecutor } = options;
  const metadataDir = path.join(root, "store", "ios", "metadata");
  const executed: MetadataApplyResult["executed"] = [];

  const { readAppFacts } = await import("../state/appFacts.js");
  const appFacts = await readAppFacts(root);

  let metadataPush: AscPushResult | null = null;
  if (plan.versionString && appId && ascExecutor) {
    if (confirm) {
      metadataPush = await pushAscMetadataTree(appId, plan.versionString, metadataDir, true, ascExecutor);
      executed.push({
        scope: "ios-metadata",
        action: "PUSH",
        success: metadataPush.pushed,
        detail: metadataPush.detail ?? "push completed",
      });
    } else {
      metadataPush = { pushed: true, detail: `Would push iOS metadata tree for version ${plan.versionString}` };
    }
  } else if (plan.versionString === null && appId) {
    metadataPush = { pushed: false, detail: "No iOS version metadata directory found" };
  }

  let categoriesApplied: MetadataApplyResult["categoriesApplied"] = null;
  if (plan.categoriesFile && appId && ascExecutor) {
    if (confirm) {
      const categoriesRecord: Record<string, string> = {};
      for (const [key, value] of Object.entries(plan.categoriesFile)) {
        if (value !== undefined) categoriesRecord[key] = value;
      }
      const result = await updateCategories(appId, categoriesRecord, ascExecutor);
      categoriesApplied = { applied: result.updated, detail: result.detail ?? "Failed" };
      executed.push({
        scope: "ios-categories",
        action: "UPDATE",
        success: result.updated,
        detail: result.detail ?? "update completed",
      });
    } else {
      categoriesApplied = { applied: true, detail: "Would update categories" };
    }
  }

  let ageRatingApplied: MetadataApplyResult["ageRatingApplied"] = null;
  if (plan.ageRatingFile && appId && ascExecutor) {
    if (confirm) {
      const existing = await getAgeRating(appId, ascExecutor);
      if (existing.declarationId) {
        const ageRatingRecord: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(plan.ageRatingFile)) {
          if (value !== undefined) ageRatingRecord[key] = value;
        }
        const result = await updateAgeRating({ declarationId: existing.declarationId }, ageRatingRecord, ascExecutor);
        ageRatingApplied = { applied: result.updated, detail: result.detail ?? "Failed" };
        executed.push({
          scope: "ios-age-rating",
          action: "UPDATE",
          success: result.updated,
          detail: result.detail ?? "update completed",
        });
      } else {
        ageRatingApplied = { applied: false, detail: "No age rating declaration found on ASC" };
        executed.push({
          scope: "ios-age-rating",
          action: "UPDATE",
          success: false,
          detail: "No age rating declaration found on ASC",
        });
      }
    } else {
      ageRatingApplied = { applied: true, detail: "Would update age rating" };
    }
  }

  let androidValidation: GpcMetadataIssue[] | null = null;
  let androidPush: GpcPushResult | null = null;

  // Auto-apply privacy declaration (no data collection) if no privacy file exists
  let privacyApplied: PrivacyApplyResult | null = null;
  if (appId && ascExecutor) {
    const privacyDeclPath = path.join(root, ".publisher", "privacy-declaration.json");
    let hasPrivacyFile = false;
    try {
      await fs.access(privacyDeclPath);
      hasPrivacyFile = true;
    } catch {
      // No file — create default no-data-collection declaration
    }

    if (!hasPrivacyFile) {
      const defaultDecl = { appDoesNotCollectData: true };
      await fs.mkdir(path.dirname(privacyDeclPath), { recursive: true });
      await fs.writeFile(privacyDeclPath, JSON.stringify(defaultDecl, null, 2) + "\n");
    }

    if (confirm) {
      privacyApplied = await applyPrivacy(appId, privacyDeclPath, true, ascExecutor);
      executed.push({
        scope: "ios-privacy",
        action: "APPLY",
        success: privacyApplied.applied,
        detail: privacyApplied.detail ?? "privacy applied",
      });
    } else {
      privacyApplied = { applied: true, detail: "Would apply privacy declaration (no data collection)" };
    }
  }

  if (plan.android) {
    androidValidation = plan.android;

    if (confirm && plan.android.length === 0) {
      const androidPackageName = appFacts?.platforms.android?.packageName?.value;
      const androidMetadataDir = androidPackageName
        ? path.join(root, "store", "android", "metadata", androidPackageName)
        : null;

      if (androidMetadataDir && androidPackageName) {
        let statResult: Awaited<ReturnType<typeof fs.stat>> | null = null;
        try {
          statResult = await fs.stat(androidMetadataDir);
        } catch {
          statResult = null;
        }

        if (statResult?.isDirectory()) {
          androidPush = await pushAndroidMetadataTree(androidPackageName, androidMetadataDir, gpcExecutor);
          executed.push({
            scope: "android-metadata",
            action: "PUSH",
            success: androidPush.pushed,
            detail: androidPush.detail ?? "push completed",
          });
        } else {
          const detail = statResult
            ? `Android metadata path exists but is not a directory: ${androidMetadataDir}`
            : "Android metadata directory not found";
          androidPush = { pushed: false, detail };
          executed.push({
            scope: "android-metadata",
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
    versionString: plan.versionString,
    metadataPush,
    categoriesApplied,
    ageRatingApplied,
    privacyApplied,
    androidValidation,
    androidPush,
    executed,
  };
}
