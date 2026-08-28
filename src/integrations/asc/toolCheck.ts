import { execFile } from "node:child_process";

export type AscCommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string> }
) => Promise<{ stdout: string }>;

export const defaultAscCommandExecutor: AscCommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, env: opts.env, maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        Object.assign(error, { stdout, stderr });
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

export interface AscToolCheckResult {
  available: boolean;
  reason?: string;
}

/**
 * Checks whether the `asc` CLI is installed and runnable on this host.
 * `asc` requires macOS (Swift, macOS 13+) — on any other platform it
 * reports `unable_to_run` without attempting to invoke the binary.
 */
export async function checkAscToolAvailable(
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscToolCheckResult> {
  if (process.platform !== "darwin") {
    return {
      available: false,
      reason: "asc requires macOS (Swift, macOS 13+)",
    };
  }

  try {
    await executor("asc", ["--version"], {});
    return { available: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return {
        available: false,
        reason: "asc CLI not found on PATH — install via Homebrew",
      };
    }
    // Binary exists but errored (e.g. missing auth) — tool is installed.
    return { available: true };
  }
}
