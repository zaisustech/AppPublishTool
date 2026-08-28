import { EasCommandExecutor, defaultEasCommandExecutor } from "./auth.js";

export type Platform = "ios" | "android";

export interface EasStartBuildResult {
  buildId: string;
  detail?: string;
}

export interface EasBuildStatusResult {
  found: boolean;
  buildId?: string;
  status?: string;
  detail?: string;
}

export interface EasSubmitBuildResult {
  submissionId: string;
  detail?: string;
}

export interface EasSubmitStatusResult {
  found: boolean;
  submissionId?: string;
  status?: string;
  detail?: string;
}

/**
 * Extracts an ID from EAS CLI JSON output.
 * Checks common field names defensively: "id", "buildId", "submissionId".
 * Returns the ID or null if not found.
 *
 * EAS CLI JSON output shape (confirmed from expo/eas-cli source):
 * - `eas build --json`: { id: string, status: string, ... }
 * - `eas submit --json`: { id: string, status: string, ... }
 */
function extractId(json: Record<string, unknown>): string | null {
  for (const key of ["id", "buildId", "submissionId"]) {
    const val = json[key];
    if (typeof val === "string" && val.length > 0) {
      return val;
    }
  }
  return null;
}

/**
 * Starts a new EAS build for the given profile.
 * Mutating — wraps `eas build -p <platform> -e <profile> --non-interactive --json --no-wait`.
 * Returns immediately with the build ID; never waits for completion.
 */
export async function startBuild(
  profile: string,
  executor: EasCommandExecutor = defaultEasCommandExecutor,
  platform: Platform = "ios"
): Promise<EasStartBuildResult> {
  const { stdout } = await executor("eas", [
    "build",
    "-p", platform,
    "-e", profile,
    "--non-interactive",
    "--json",
    "--no-wait",
  ], {});

  let buildId: string | null;
  try {
    const parsed = JSON.parse(stdout);
    // EAS may return an array or a single object
    const buildObj = Array.isArray(parsed) ? parsed[0] : parsed;
    buildId = extractId(buildObj as Record<string, unknown>);
  } catch {
    buildId = null;
  }

  if (!buildId) {
    throw new Error(
      `Failed to parse build ID from EAS output. Raw output: ${stdout.slice(0, 500)}`
    );
  }

  return { buildId, detail: `Build started: ${buildId}` };
}

/**
 * Gets the status of a previously started EAS build.
 * Read-only — wraps `eas build:view <buildId> --json`.
 */
export async function getBuildStatus(
  buildId: string,
  executor: EasCommandExecutor = defaultEasCommandExecutor
): Promise<EasBuildStatusResult> {
  try {
    const { stdout } = await executor("eas", ["build:view", buildId, "--json"], {});
    const parsed = JSON.parse(stdout) as Record<string, unknown>;
    const status = typeof parsed.status === "string" ? parsed.status : undefined;
    return { found: true, buildId, status, detail: `Build ${buildId}: ${status ?? "unknown status"}` };
  } catch (err) {
    const message = (err as Error).message ?? "";
    if (message.includes("not found") || message.includes("NOT_FOUND")) {
      return { found: false, buildId, detail: `Build ${buildId} not found` };
    }
    return { found: false, buildId, detail: `Failed to get build status: ${message}` };
  }
}

/**
 * Submits a completed EAS build to the App Store.
 * Mutating — wraps `eas submit -p <platform> --id <buildId> --non-interactive --json --no-wait`.
 * Returns immediately with the submission ID; never waits for completion.
 */
export async function submitBuild(
  buildId: string,
  profile: string,
  executor: EasCommandExecutor = defaultEasCommandExecutor,
  platform: Platform = "ios"
): Promise<EasSubmitBuildResult> {
  const { stdout } = await executor("eas", [
    "submit",
    "-p", platform,
    "--id", buildId,
    "--non-interactive",
    "--json",
    "--no-wait",
  ], {});

  let submissionId: string | null;
  try {
    const parsed = JSON.parse(stdout);
    const subObj = Array.isArray(parsed) ? parsed[0] : parsed;
    submissionId = extractId(subObj as Record<string, unknown>);
  } catch {
    submissionId = null;
  }

  if (!submissionId) {
    throw new Error(
      `Failed to parse submission ID from EAS output. Raw output: ${stdout.slice(0, 500)}`
    );
  }

  return { submissionId, detail: `Submission started: ${submissionId}` };
}

/**
 * Gets the status of a previously started EAS submission.
 * Read-only — wraps `eas submit:view <submissionId> --json`.
 */
export async function getSubmitStatus(
  submissionId: string,
  executor: EasCommandExecutor = defaultEasCommandExecutor
): Promise<EasSubmitStatusResult> {
  try {
    const { stdout } = await executor("eas", ["submit:view", submissionId, "--json"], {});
    const parsed = JSON.parse(stdout) as Record<string, unknown>;
    const status = typeof parsed.status === "string" ? parsed.status : undefined;
    return { found: true, submissionId, status, detail: `Submission ${submissionId}: ${status ?? "unknown status"}` };
  } catch (err) {
    const message = (err as Error).message ?? "";
    if (message.includes("not found") || message.includes("NOT_FOUND")) {
      return { found: false, submissionId, detail: `Submission ${submissionId} not found` };
    }
    return { found: false, submissionId, detail: `Failed to get submission status: ${message}` };
  }
}
