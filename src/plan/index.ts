import { readAppFacts, AppFacts } from "../state/appFacts.js";
import { FactStatus } from "../shared/types.js";
import { ProposedAction } from "../discovery/storeResourceModel.js";
import { checkAscToolAvailable, checkAscAuth, findAscApp, checkBundleId, AscCommandExecutor } from "../integrations/asc/index.js";
import { checkGpcToolAvailable, checkGpcAuth, findGpcApp, GpcCommandExecutor } from "../integrations/gpc/index.js";
import { getAndroidServiceAccountPath } from "../credentials/store.js";

export interface BundleIdDecision {
  action: "REUSE" | "CREATE";
  detail: string;
}

export interface PlatformPlan {
  platform: "ios" | "android";
  enabled: boolean;
  identifier?: string;
  identifierStatus?: FactStatus;
  action: ProposedAction;
  detail: string;
  authRequired?: boolean;
  bundleId?: BundleIdDecision;
}

export interface PlanReport {
  platforms: PlatformPlan[];
  factsPath: string;
}

export interface PlanOptions {
  root: string;
  ascExecutor?: AscCommandExecutor;
  gpcExecutor?: GpcCommandExecutor;
}

/**
 * Evaluates the CHECK -> REUSE | CREATE | UPDATE | BLOCK decision
 * for each enabled platform in .publisher/app-facts.json.
 *
 * Read-only — performs zero mutating operations on ASC, GPC, or EAS.
 */
export async function runPlan(options: PlanOptions): Promise<PlanReport> {
  const { root, ascExecutor, gpcExecutor } = options;
  const facts = await readAppFacts(root);

  if (!facts) {
    throw new Error("No app facts found. Run `zapp discover` first.");
  }

  const platforms: PlatformPlan[] = [];

  // Check iOS
  const ios = facts.platforms.ios;
  if (ios?.enabled) {
    const bundleId = ios.bundleIdentifier;
    platforms.push(await evaluateIosPlatform(bundleId, ascExecutor, gpcExecutor));
  } else {
    platforms.push({
      platform: "ios",
      enabled: false,
      action: "BLOCK",
      detail: "iOS platform not enabled",
    });
  }

  // Check Android
  const android = facts.platforms.android;
  if (android?.enabled) {
    const packageName = android.packageName;
    platforms.push(await evaluateAndroidPlatform(packageName, gpcExecutor));
  } else {
    platforms.push({
      platform: "android",
      enabled: false,
      action: "BLOCK",
      detail: "Android platform not enabled",
    });
  }

  return {
    platforms,
    factsPath: `${root}/.publisher/app-facts.json`,
  };
}

async function evaluateIosPlatform(
  bundleIdentifier: { value: string | null; status: FactStatus },
  ascExecutor?: AscCommandExecutor,
  _gpcExecutor?: GpcCommandExecutor
): Promise<PlatformPlan> {
  const base: PlatformPlan = {
    platform: "ios",
    enabled: true,
    identifier: bundleIdentifier.value ?? undefined,
    identifierStatus: bundleIdentifier.status,
    action: "BLOCK",
    detail: "",
  };

  // Check identity verification
  if (!bundleIdentifier.value || bundleIdentifier.status !== "VERIFIED") {
    return {
      ...base,
      action: "BLOCK",
      detail: bundleIdentifier.value
        ? `Bundle identifier status is ${bundleIdentifier.status}, must be VERIFIED`
        : "Bundle identifier missing — run `zapp discover` to resolve it",
    };
  }

  // Check ASC tool availability
  const toolResult = await checkAscToolAvailable(ascExecutor);
  if (!toolResult.available) {
    return {
      ...base,
      action: "BLOCK",
      detail: `ASC cannot be checked: ${toolResult.reason}`,
    };
  }

  // Check ASC authentication
  const authResult = await checkAscAuth(ascExecutor);
  if (!authResult.authenticated) {
    return {
      ...base,
      action: "BLOCK",
      authRequired: true,
      detail: `ASC authentication required: ${authResult.detail}`,
    };
  }

  // Look up the app in ASC
  const appResult = await findAscApp(bundleIdentifier.value, bundleIdentifier.status, ascExecutor);

  // Check bundle ID existence (independent of app-record check)
  const bundleIdResult = await checkBundleId(
    bundleIdentifier.value,
    bundleIdentifier.status,
    ascExecutor
  );

  const bundleIdDecision: BundleIdDecision = bundleIdResult.found
    ? { action: "REUSE", detail: bundleIdResult.detail ?? `Bundle ID already registered` }
    : { action: "CREATE", detail: `Bundle ID not yet registered for ${bundleIdentifier.value} — would register` };

  if (appResult.refusal) {
    return {
      ...base,
      action: "BLOCK",
      detail: appResult.refusal,
      bundleId: bundleIdDecision,
    };
  }

  if (appResult.found) {
    return {
      ...base,
      action: "REUSE",
      detail: `Existing ASC app found: ${appResult.appName ?? bundleIdentifier.value}`,
      bundleId: bundleIdDecision,
    };
  }

  // iOS: not found = BLOCK (manual App Store Connect step, never CREATE)
  // App-record creation is only possible via Apple's private iris/cookie-session API,
  // which Zapp does not automate — same constraint as Android.
  return {
    ...base,
    action: "BLOCK",
    detail: `No ASC app found for bundle identifier ${bundleIdentifier.value} — app creation is a manual App Store Connect step`,
    bundleId: bundleIdDecision,
  };
}

async function evaluateAndroidPlatform(
  packageName: { value: string | null; status: FactStatus },
  gpcExecutor?: GpcCommandExecutor
): Promise<PlatformPlan> {
  const base: PlatformPlan = {
    platform: "android",
    enabled: true,
    identifier: packageName.value ?? undefined,
    identifierStatus: packageName.status,
    action: "BLOCK",
    detail: "",
  };

  // Check identity verification
  if (!packageName.value || packageName.status !== "VERIFIED") {
    return {
      ...base,
      action: "BLOCK",
      detail: packageName.value
        ? `Package name status is ${packageName.status}, must be VERIFIED`
        : "Package name missing — run `zapp discover` to resolve it",
    };
  }

  // Check GPC tool availability
  const toolResult = await checkGpcToolAvailable(gpcExecutor);
  if (!toolResult.available) {
    return {
      ...base,
      action: "BLOCK",
      detail: `GPC cannot be checked: ${toolResult.reason}`,
    };
  }

  // Check GPC authentication (real check, since we already have a verified package name)
  const serviceAccountPath = await getAndroidServiceAccountPath();
  const authResult = await checkGpcAuth(gpcExecutor, serviceAccountPath ?? undefined, packageName.value);
  if (!authResult.authenticated) {
    return {
      ...base,
      action: "BLOCK",
      authRequired: true,
      detail: `GPC authentication required: ${authResult.detail}`,
    };
  }

  // Look up the app in Play Console
  const appResult = await findGpcApp(
    packageName.value,
    packageName.status,
    gpcExecutor,
    serviceAccountPath ?? undefined
  );

  if (appResult.refusal) {
    return {
      ...base,
      action: "BLOCK",
      detail: appResult.refusal,
    };
  }

  if (appResult.found) {
    return {
      ...base,
      action: "REUSE",
      detail: `Existing Play Console app found: ${appResult.appName ?? packageName.value}`,
    };
  }

  // Android: not found = BLOCK (manual Play Console step, never CREATE)
  return {
    ...base,
    action: "BLOCK",
    detail: `No Play Console app found for package ${packageName.value} — app creation is a manual Play Console step`,
  };
}
