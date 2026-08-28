import { execFile } from "node:child_process";

export type GpcCommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string> }
) => Promise<{ stdout: string }>;

export const defaultGpcCommandExecutor: GpcCommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, env: opts.env }, (error, stdout, stderr) => {
      if (error) {
        // gpc exits non-zero for real failures, but also for commands whose
        // whole point is signaling a non-empty result via exit code (e.g.
        // `gpc metadata validate` exits 1 when it finds issues, after already
        // printing them to stdout as valid JSON). Attach the captured
        // stdout/stderr to the rejection so callers that need to distinguish
        // "ran successfully and reported issues" from "genuinely failed to
        // run" can inspect it instead of losing that output entirely.
        Object.assign(error, { stdout, stderr });
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

export interface GpcToolCheckResult {
  available: boolean;
  reason?: string;
}

/**
 * Checks whether the `gpc` CLI is installed and runnable.
 * Reports `unable_to_run` (not `fail`) when missing.
 */
export async function checkGpcToolAvailable(
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcToolCheckResult> {
  try {
    await executor("gpc", ["--version"], {});
    return { available: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return {
        available: false,
        reason: "gpc CLI not found on PATH",
      };
    }
    // Binary exists but errored — tool is installed.
    return { available: true };
  }
}
