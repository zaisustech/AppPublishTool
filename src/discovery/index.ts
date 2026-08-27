import { inspectPackageJson } from "./inspectors/packageJson.js";
import { inspectAppConfig } from "./inspectors/appConfig.js";
import { inspectEasJson } from "./inspectors/easJson.js";
import { inspectNativeFolders } from "./inspectors/nativeFolders.js";
import { inspectDocs } from "./inspectors/docs.js";
import { inspectGitHistory, GitLogExecutor } from "./inspectors/gitHistory.js";
import { resolveExpoConfig, ExpoConfigExecutor, ResolvedExpoConfig } from "./expoConfig.js";
import { resolveFact } from "./sourceOfTruth.js";
import { collectSourceFiles } from "./capabilities/sourceScanner.js";
import { detectCapabilities } from "./capabilities/detect.js";
import { computeUnderstandingScore } from "./understandingScore.js";
import { buildStoreResource, validateIdentity, StoreResource } from "./storeResourceModel.js";
import { AppFacts, APP_FACTS_SCHEMA_VERSION, Blocker, writeAppFacts } from "../state/appFacts.js";
import { Candidate, Fact } from "../shared/types.js";

export interface DiscoverOptions {
  root: string;
  expoConfigExecutor?: ExpoConfigExecutor;
  gitLogExecutor?: GitLogExecutor;
  /** Regex patterns whose match in README/docs, combined with contradicting source
   *  evidence, produces a CONFLICTED fact. Keyed by capability id. */
  docClaimPatterns?: Record<string, RegExp>;
}

export interface DiscoverResult {
  facts: AppFacts;
  factsPath: string;
  expoConfigResolved: boolean;
  expoConfigError?: string;
}

function isPlatformEnabled(config: ResolvedExpoConfig | undefined, platform: "ios" | "android"): boolean {
  const platforms = (config as { platforms?: unknown })?.platforms;
  if (Array.isArray(platforms) && platforms.length > 0) {
    return platforms.includes(platform);
  }
  return true;
}

function buildIdentityFact(
  value: string | undefined,
  enabled: boolean
): Fact<string> {
  const candidates: Candidate<string>[] = [];
  if (value) {
    candidates.push({
      value,
      source: "resolved-expo-config",
      detail: "resolved via `npx expo config --type public --json`",
      confidence: "verified",
    });
  }
  const fact = resolveFact(candidates);
  if (fact.status === "UNKNOWN" && enabled) {
    return { ...fact, status: "NEEDS_USER_INPUT" };
  }
  return fact;
}

const DEFAULT_DOC_CLAIM_PATTERNS: Record<string, RegExp> = {
  analytics: /\bno analytics\b|\bdoes not collect analytics\b|\bno tracking\b/i,
};

export async function discover(options: DiscoverOptions): Promise<DiscoverResult> {
  const { root } = options;

  const [packageJson, appConfig, easJson, nativeFolders, docs, gitHistory] = await Promise.all([
    inspectPackageJson(root),
    inspectAppConfig(root),
    inspectEasJson(root),
    inspectNativeFolders(root),
    inspectDocs(root),
    inspectGitHistory(root, options.gitLogExecutor),
  ]);

  const expoResult = await resolveExpoConfig(root, options.expoConfigExecutor);
  const resolvedConfig = expoResult.config;

  const iosEnabled = isPlatformEnabled(resolvedConfig, "ios");
  const androidEnabled = isPlatformEnabled(resolvedConfig, "android");

  const iosBundleIdentifier = buildIdentityFact(resolvedConfig?.ios?.bundleIdentifier, iosEnabled);
  const androidPackageName = buildIdentityFact(resolvedConfig?.android?.package, androidEnabled);

  const blockers: Blocker[] = [];
  if (iosEnabled && !iosBundleIdentifier.value) {
    blockers.push({
      code: "IOS_BUNDLE_IDENTIFIER_MISSING",
      message: "iOS is enabled but no verified ios.bundleIdentifier was found. Set it in app.json/app.config.* — Zapp will never guess it from the app name.",
    });
  }
  if (androidEnabled && !androidPackageName.value) {
    blockers.push({
      code: "ANDROID_PACKAGE_MISSING",
      message: "Android is enabled but no verified android.package was found. Set it in app.json/app.config.* — Zapp will never guess it from the app name.",
    });
  }

  const sourceFiles = await collectSourceFiles(root);
  const pluginsRaw = (resolvedConfig as { plugins?: unknown[] })?.plugins;

  const capabilities = detectCapabilities({
    dependencies: packageJson.dependencies,
    devDependencies: packageJson.devDependencies,
    sourceFiles,
    expoPlugins: pluginsRaw,
    iosInfoPlistRaw: nativeFolders.ios.infoPlist?.raw,
    androidManifestRaw: nativeFolders.android.manifest?.raw,
  });

  const conflicts: { field: string; fact: Fact<unknown> }[] = [];
  const claimPatterns = options.docClaimPatterns ?? DEFAULT_DOC_CLAIM_PATTERNS;
  const docText = [docs.readme.raw, ...docs.prdCandidates.map((d) => d.raw)]
    .filter(Boolean)
    .join("\n");

  for (const capability of capabilities) {
    const pattern = claimPatterns[capability.id];
    if (!pattern || !docText || !pattern.test(docText)) continue;
    const hasContraryEvidence = capability.installed || capability.imported || capability.used;
    if (!hasContraryEvidence) continue;

    const candidates: Candidate<boolean>[] = [
      {
        value: false,
        source: docs.readme.raw && pattern.test(docs.readme.raw) ? "readme" : "prd",
        detail: `documentation claims no "${capability.label}"`,
        confidence: "inferred",
      },
      {
        value: true,
        source: "source-code",
        detail: `capability evidence found for "${capability.label}"`,
        confidence: "verified",
      },
    ];
    const fact = resolveFact(candidates);
    conflicts.push({ field: `capabilities.${capability.id}`, fact: fact as Fact<unknown> });
  }

  const projectType = appConfig.usesDynamicConfig || appConfig.appJson.present || packageJson.dependencies["expo"]
    ? "expo"
    : "unknown";
  const projectName =
    (resolvedConfig as { name?: string })?.name ?? packageJson.name ?? "unknown";

  const understandingScore = computeUnderstandingScore({
    hasDocs: docs.readme.present || docs.prdCandidates.length > 0,
    capabilities,
    hadPermissionSignals:
      Boolean(nativeFolders.ios.infoPlist?.present) ||
      Boolean(nativeFolders.android.manifest?.present) ||
      Boolean(pluginsRaw && pluginsRaw.length > 0),
    packageJsonPresent: packageJson.present,
    platformIdentityFacts: [
      ...(iosEnabled ? [iosBundleIdentifier] : []),
      ...(androidEnabled ? [androidPackageName] : []),
    ],
    conflictCount: conflicts.length,
    easJsonPresent: easJson.present,
  });

  const storeResources: StoreResource<unknown>[] = [];
  if (iosEnabled) {
    const identity = validateIdentity(iosBundleIdentifier.value, iosBundleIdentifier.evidence[0]?.source ?? null);
    storeResources.push(
      await buildStoreResource("ios-app", identity, { bundleIdentifier: iosBundleIdentifier.value })
    );
  }
  if (androidEnabled) {
    const identity = validateIdentity(androidPackageName.value, androidPackageName.evidence[0]?.source ?? null);
    storeResources.push(
      await buildStoreResource("android-app", identity, { packageName: androidPackageName.value })
    );
  }

  const facts: AppFacts = {
    schemaVersion: APP_FACTS_SCHEMA_VERSION,
    project: { type: projectType, name: projectName },
    platforms: {
      ios: { enabled: iosEnabled, bundleIdentifier: iosBundleIdentifier },
      android: { enabled: androidEnabled, packageName: androidPackageName },
    },
    capabilities,
    privacy: {},
    analysis: { understandingScore },
    blockers,
    conflicts,
    storeResources,
  };

  const factsPath = await writeAppFacts(root, facts);
  return {
    facts,
    factsPath,
    expoConfigResolved: resolvedConfig !== undefined,
    expoConfigError: expoResult.error,
  };
}
