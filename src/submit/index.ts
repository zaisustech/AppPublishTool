import { promises as fs } from "node:fs";
import path from "node:path";
import { BuildMode } from "../build/index.js";
import { checkEasAuth, EasCommandExecutor } from "../integrations/eas/auth.js";
import { Platform, submitBuild } from "../integrations/eas/build.js";
import { checkGpcAuth, checkGpcToolAvailable, findGpcApp, GpcCommandExecutor, uploadRelease } from "../integrations/gpc/index.js";
import { getAndroidServiceAccountPath } from "../credentials/store.js";
import { readAppFacts } from "../state/appFacts.js";
import { readEasState, writeEasState } from "../state/easState.js";

export type SubmitMode = BuildMode | "google-play";

export interface SubmitOptions {
  root: string;
  buildId?: string;
  profile?: string;
  platform?: Platform;
  mode?: BuildMode;
  confirm?: boolean;
  easExecutor?: EasCommandExecutor;
  gpcExecutor?: GpcCommandExecutor;
}

export interface SubmitResult {
  dryRun: boolean;
  submissionId?: string;
  buildId?: string;
  artifactPath?: string;
  track?: string;
  profile: string;
  mode: SubmitMode;
  authenticated: boolean;
  authProvider: "EAS" | "GPC" | "ASC";
  statusCode?: "ios_submit_not_supported";
  authDetail?: string;
  detail?: string;
}

function resolveAndroidTrack(profile: string): string | null {
  switch (profile) {
    case "development":
    case "preview":
      return "internal";
    case "internal":
    case "alpha":
    case "beta":
    case "production":
      return profile;
    default:
      return null;
  }
}

function defaultAndroidAabPath(root: string): string {
  return path.join(root, "android", "app", "build", "outputs", "bundle", "release", "app-release.aab");
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs `zapp submit` — either as a dry-run (no --confirm) or confirmed.
 * Without --confirm: reports what would be submitted, calling no mutating operation.
 * With --confirm: checks EAS auth, submits the build, returns immediately.
 */
export async function runSubmit(options: SubmitOptions): Promise<SubmitResult> {
  const { root, profile = "production", platform = "ios", mode = "eas", confirm = false, easExecutor, gpcExecutor } = options;

  if (platform === "android") {
    const track = resolveAndroidTrack(profile);
    if (!track) {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        authenticated: false,
        authProvider: "GPC",
        detail: `Android submit profile "${profile}" is unsupported. Use one of: development, preview, internal, alpha, beta, production.`,
      };
    }

    const facts = await readAppFacts(root);
    const packageName = facts?.platforms.android?.packageName;
    if (!packageName?.value || packageName.status !== "VERIFIED") {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        track,
        authenticated: false,
        authProvider: "GPC",
        detail: packageName?.value
          ? `Android package name status is ${packageName.status}; run \`zapp discover\` until it is VERIFIED before submitting.`
          : "No verified Android package name found. Run `zapp discover` first.",
      };
    }

    const artifactPath = defaultAndroidAabPath(root);
    if (!(await fileExists(artifactPath))) {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        track,
        artifactPath,
        authenticated: false,
        authProvider: "GPC",
        detail: `No release AAB found at ${artifactPath}. Build it first with \`cd android && ./gradlew bundleRelease\`.`,
      };
    }

    const toolResult = await checkGpcToolAvailable(gpcExecutor);
    if (!toolResult.available) {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        track,
        artifactPath,
        authenticated: false,
        authProvider: "GPC",
        detail: `GPC cannot be checked: ${toolResult.reason}`,
      };
    }

    const serviceAccountPath = await getAndroidServiceAccountPath();
    const authResult = await checkGpcAuth(gpcExecutor, serviceAccountPath ?? undefined, packageName.value);
    if (!authResult.authenticated) {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        track,
        artifactPath,
        authenticated: false,
        authProvider: "GPC",
        authDetail: authResult.detail,
        detail: `GPC authentication required: ${authResult.detail}`,
      };
    }

    const appResult = await findGpcApp(packageName.value, packageName.status, gpcExecutor, serviceAccountPath ?? undefined);
    if (!appResult.found) {
      return {
        dryRun: !confirm,
        profile,
        mode: "google-play",
        track,
        artifactPath,
        authenticated: true,
        authProvider: "GPC",
        authDetail: authResult.detail,
        detail: appResult.detail ?? appResult.refusal ?? `No Play Console app found for ${packageName.value}`,
      };
    }

    if (!confirm) {
      return {
        dryRun: true,
        profile,
        mode: "google-play",
        track,
        artifactPath,
        authenticated: true,
        authProvider: "GPC",
        authDetail: authResult.detail,
        detail: `Would upload ${artifactPath} to Google Play track "${track}" for ${packageName.value}`,
      };
    }

    const uploadResult = await uploadRelease({
      packageName: packageName.value,
      filePath: artifactPath,
      track,
      serviceAccountPath: serviceAccountPath ?? undefined,
    }, gpcExecutor);

    return {
      dryRun: false,
      buildId: uploadResult.versionCode,
      submissionId: uploadResult.versionCode,
      profile,
      mode: "google-play",
      track,
      artifactPath,
      authenticated: true,
      authProvider: "GPC",
      authDetail: authResult.detail,
      detail: uploadResult.detail,
    };
  }

  if (mode === "app-store") {
    return {
      dryRun: !confirm,
      buildId: options.buildId,
      profile,
      mode,
      authenticated: true,
      authProvider: "ASC",
      statusCode: "ios_submit_not_supported",
      detail: "zapp submit --platform ios --mode app-store is not implemented yet because the current iOS app-store path does not have a verified attach-existing-build primitive",
    };
  }

  // Resolve build ID: explicit flag > recorded state
  let buildId = options.buildId;
  if (!buildId) {
    const state = await readEasState(root);
    buildId = state[platform as keyof typeof state]?.lastBuildId;
  }

  // Always check EAS auth status for reporting
  const authResult = await checkEasAuth(easExecutor);

  if (!confirm) {
    return {
      dryRun: true,
      buildId,
      profile,
      mode,
      authenticated: authResult.authenticated,
      authProvider: "EAS",
      authDetail: authResult.detail,
      detail: buildId
        ? `Would submit build ${buildId} with profile "${profile}"`
        : `No build ID specified and no recorded build found`,
    };
  }

  // Confirm path: block if not authenticated
  if (!authResult.authenticated) {
    return {
      dryRun: false,
      buildId,
      profile,
      mode,
      authenticated: false,
      authProvider: "EAS",
      authDetail: authResult.detail,
      detail: `EAS authentication required: ${authResult.detail}`,
    };
  }

  // Block if no build ID
  if (!buildId) {
    return {
      dryRun: false,
      profile,
      mode,
      authenticated: true,
      authProvider: "EAS",
      authDetail: authResult.detail,
      detail: `No build ID specified and no recorded build found. Run \`zapp build --confirm\` first.`,
    };
  }

  // Submit the build
  const submitResult = await submitBuild(buildId, profile, easExecutor, platform);

  // Persist the submission ID
  const state = await readEasState(root);
  await writeEasState(root, {
    ...state,
    [platform]: {
      ...state[platform as keyof typeof state],
      lastBuildId: buildId,
      lastSubmissionId: submitResult.submissionId,
    },
  });

  return {
    dryRun: false,
    submissionId: submitResult.submissionId,
    buildId,
    profile,
    mode,
    authenticated: true,
    authProvider: "EAS",
    authDetail: authResult.detail,
    detail: submitResult.detail,
  };
}
