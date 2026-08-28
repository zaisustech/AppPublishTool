import { GpcCommandExecutor, defaultGpcCommandExecutor } from "./toolCheck.js";

export interface GpcMetadataIssue {
  locale?: string;
  field?: string;
  message?: string;
  [key: string]: unknown;
}

export interface GpcValidateResult {
  valid: boolean;
  issues: GpcMetadataIssue[];
}

export interface GpcPushResult {
  pushed: boolean;
  detail?: string;
}

/**
 * Validates a local Android metadata tree using `gpc metadata validate`.
 * Read-only — makes zero calls to the Google Play Developer API.
 *
 * IMPORTANT: gpc returns bare JSON (no `{data:[...]}` envelope) —
 * parse directly as the returned value.
 */
export async function validateMetadataTree(
  packageName: string,
  dir: string,
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcMetadataIssue[]> {
  const args = [
    "metadata", "validate",
    "--app", packageName,
    "--dir", dir,
    "--output", "json",
  ];

  let stdout: string;
  try {
    ({ stdout } = await executor("gpc", args, {}));
  } catch (err) {
    // `gpc metadata validate` exits non-zero specifically when it finds
    // issues — it has already printed the real issues JSON to stdout before
    // returning that error (confirmed against gpc's own source). Treat a
    // rejection carrying parseable stdout as "ran successfully and reported
    // issues," not as a genuine failure to run.
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (!capturedStdout) {
      throw err;
    }
    stdout = capturedStdout;
  }

  const parsed = JSON.parse(stdout);
  // gpc returns bare array of issues, no envelope
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed as GpcMetadataIssue[];
}

/**
 * Pushes a local Android metadata tree to Play Console using
 * `gpc metadata push --confirm`. Mutating — always requires --confirm.
 *
 * This operation is atomic: all locales are applied in one transaction.
 */
export async function pushMetadataTree(
  packageName: string,
  dir: string,
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcPushResult> {
  try {
    await executor("gpc", [
      "metadata", "push",
      "--app", packageName,
      "--dir", dir,
      "--confirm",
      "--output", "json",
    ], {});
    return { pushed: true, detail: "Android metadata pushed successfully" };
  } catch (err) {
    // `gpc metadata push` pre-validates the local tree and, on failure,
    // prints the specific issues to stdout before exiting non-zero (same
    // pattern as `gpc metadata validate`) — surface those specifics instead
    // of just the generic "command failed" message when they're available.
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const issues = JSON.parse(capturedStdout);
        if (Array.isArray(issues) && issues.length > 0) {
          const summary = issues
            .map((i: GpcMetadataIssue) => i.message ?? JSON.stringify(i))
            .join("; ");
          return { pushed: false, detail: `Failed to push Android metadata — validation issues: ${summary}` };
        }
      } catch {
        // stdout wasn't a parseable issues array — fall through to the generic detail below.
      }
    }
    return { pushed: false, detail: `Failed to push Android metadata: ${(err as Error).message}` };
  }
}
