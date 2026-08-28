import { checkEasAuth, EasCommandExecutor } from "../integrations/eas/auth.js";
import { Platform, submitBuild } from "../integrations/eas/build.js";
import { readEasState, writeEasState } from "../state/easState.js";

export interface SubmitOptions {
  root: string;
  buildId?: string;
  profile?: string;
  platform?: Platform;
  confirm?: boolean;
  easExecutor?: EasCommandExecutor;
}

export interface SubmitResult {
  dryRun: boolean;
  submissionId?: string;
  buildId?: string;
  profile: string;
  authenticated: boolean;
  authDetail?: string;
  detail?: string;
}

/**
 * Runs `zapp submit` — either as a dry-run (no --confirm) or confirmed.
 * Without --confirm: reports what would be submitted, calling no mutating operation.
 * With --confirm: checks EAS auth, submits the build, returns immediately.
 */
export async function runSubmit(options: SubmitOptions): Promise<SubmitResult> {
  const { root, profile = "production", platform = "ios", confirm = false, easExecutor } = options;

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
      authenticated: authResult.authenticated,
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
      authenticated: false,
      authDetail: authResult.detail,
      detail: `EAS authentication required: ${authResult.detail}`,
    };
  }

  // Block if no build ID
  if (!buildId) {
    return {
      dryRun: false,
      profile,
      authenticated: true,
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
    authenticated: true,
    authDetail: authResult.detail,
    detail: submitResult.detail,
  };
}
