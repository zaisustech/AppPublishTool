import { execFile } from "node:child_process";

export type EasCommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string> }
) => Promise<{ stdout: string }>;

export const defaultEasCommandExecutor: EasCommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, env: opts.env }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

export interface EasAuthResult {
  authenticated: boolean;
  account?: string;
  cliAvailable: boolean;
  detail?: string;
}

/**
 * Checks whether the `eas` CLI has an active authenticated session via `eas whoami`.
 * Read-only — creates, modifies, or deletes nothing.
 *
 * When the EAS CLI itself is not installed, returns `cliAvailable: false`
 * without attempting `whoami`.
 */
export async function checkEasAuth(
  executor: EasCommandExecutor = defaultEasCommandExecutor
): Promise<EasAuthResult> {
  // First check if eas is available at all
  try {
    await executor("eas", ["--version"], {});
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return {
        authenticated: false,
        cliAvailable: false,
        detail: "eas CLI not installed or not on PATH",
      };
    }
    // Other error — eas might still be usable, but we can't determine version
    return {
      authenticated: false,
      cliAvailable: false,
      detail: `eas CLI check failed: ${(err as Error).message}`,
    };
  }

  try {
    const { stdout } = await executor("eas", ["whoami"], {});
    // Real `eas whoami` output is multiple lines (username, email, then an
    // "Accounts:" listing of every account/org the user belongs to) —
    // confirmed by running it directly. Only the first line is the actual
    // username; using the whole trimmed stdout produced a messy multi-line
    // "account" value.
    const account = stdout.trim().split("\n")[0]?.trim();
    if (account) {
      return {
        authenticated: true,
        cliAvailable: true,
        account,
        detail: `authenticated as ${account}`,
      };
    }
    return {
      authenticated: false,
      cliAvailable: true,
      detail: "eas is not logged in — run `eas login` first",
    };
  } catch (err) {
    const message = (err as Error).message ?? "";
    if (
      message.includes("not logged in") ||
      message.includes("not logged")
    ) {
      return {
        authenticated: false,
        cliAvailable: true,
        detail: "eas is not logged in — run `eas login` first",
      };
    }
    return {
      authenticated: false,
      cliAvailable: true,
      detail: `eas whoami failed: ${message}`,
    };
  }
}
