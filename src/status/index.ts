import { EasCommandExecutor } from "../integrations/eas/auth.js";
import { Platform, getBuildStatus, getSubmitStatus } from "../integrations/eas/build.js";
import { readEasState } from "../state/easState.js";

export interface StatusOptions {
  root: string;
  buildId?: string;
  submissionId?: string;
  platform?: Platform;
  easExecutor?: EasCommandExecutor;
}

export interface StatusResult {
  build?: { found: boolean; buildId?: string; status?: string; detail?: string };
  submission?: { found: boolean; submissionId?: string; status?: string; detail?: string };
}

/**
 * Runs `zapp status` — read-only; reports on build/submission status.
 * Resolves IDs from flags or recorded state.
 */
export async function runStatus(options: StatusOptions): Promise<StatusResult> {
  const { root, platform = "ios", easExecutor } = options;

  // Resolve build ID: explicit flag > recorded state
  let buildId = options.buildId;
  let submissionId = options.submissionId;

  if (!buildId || !submissionId) {
    const state = await readEasState(root);
    if (!buildId) buildId = state[platform as keyof typeof state]?.lastBuildId;
    if (!submissionId) submissionId = state[platform as keyof typeof state]?.lastSubmissionId;
  }

  const result: StatusResult = {};

  if (buildId) {
    result.build = await getBuildStatus(buildId, easExecutor);
  } else {
    result.build = { found: false, detail: "No build ID specified and no recorded build found" };
  }

  if (submissionId) {
    result.submission = await getSubmitStatus(submissionId, easExecutor);
  } else {
    result.submission = { found: false, detail: "No submission ID specified and no recorded submission found" };
  }

  return result;
}
