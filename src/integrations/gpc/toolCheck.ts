import { execFile } from "node:child_process";

export type GpcCommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string> }
) => Promise<{ stdout: string }>;

export const defaultGpcCommandExecutor: GpcCommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, env: opts.env }, (error, stdout) => {
      if (error) {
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
