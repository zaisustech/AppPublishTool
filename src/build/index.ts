import { checkEasAuth, EasCommandExecutor } from "../integrations/eas/auth.js";
import { Platform, startBuild } from "../integrations/eas/build.js";
import { readEasState, writeEasState } from "../state/easState.js";

export interface BuildOptions {
  root: string;
  profile?: string;
  platform?: Platform;
  confirm?: boolean;
  easExecutor?: EasCommandExecutor;
}

export interface BuildResult {
  dryRun: boolean;
  buildId?: string;
  profile: string;
  authenticated: boolean;
  authDetail?: string;
  detail?: string;
}

/**
 * Runs `zapp build` — either as a dry-run (no --confirm) or confirmed.
 * Without --confirm: reports what would be built, calling no mutating operation.
 * With --confirm: checks EAS auth, starts the build, returns immediately.
 */
export async function runBuild(options: BuildOptions): Promise<BuildResult> {
  const { root, profile = "production", platform = "ios", confirm = false, easExecutor } = options;

  // Always check EAS auth status for reporting
  const authResult = await checkEasAuth(easExecutor);

  if (!confirm) {
    return {
      dryRun: true,
      profile,
      authenticated: authResult.authenticated,
      authDetail: authResult.detail,
      detail: authResult.authenticated
        ? `Would start ${platform === "ios" ? "iOS" : "Android"} build with profile "${profile}"`
        : `Would start ${platform === "ios" ? "iOS" : "Android"} build with profile "${profile}" (EAS not authenticated)`,
    };
  }

  // Confirm path: block if not authenticated
  if (!authResult.authenticated) {
    return {
      dryRun: false,
      profile,
      authenticated: false,
      authDetail: authResult.detail,
      detail: `EAS authentication required: ${authResult.detail}`,
    };
  }

  // Start the build
  const buildResult = await startBuild(profile, easExecutor, platform);

  // Persist the build ID
  const state = await readEasState(root);
  await writeEasState(root, {
    ...state,
    [platform]: {
      ...state[platform as keyof typeof state],
      lastBuildId: buildResult.buildId,
    },
  });

  return {
    dryRun: false,
    buildId: buildResult.buildId,
    profile,
    authenticated: true,
    authDetail: authResult.detail,
    detail: buildResult.detail,
  };
}
