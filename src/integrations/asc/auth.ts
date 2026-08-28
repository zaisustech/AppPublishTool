import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";

export interface AscAuthResult {
  authenticated: boolean;
  account?: string;
  detail?: string;
}

/**
 * Wraps `asc auth check` to determine whether the `asc` CLI has an active
 * authenticated session. Read-only — creates, modifies, or deletes nothing.
 */
export async function checkAscAuth(
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscAuthResult> {
  try {
    const { stdout } = await executor("asc", ["auth", "check"], {});
    const trimmed = stdout.trim();
    // `asc auth check` exits 0 and prints account info when authenticated.
    return {
      authenticated: true,
      account: trimmed || undefined,
      detail: trimmed || "authenticated",
    };
  } catch (err) {
    const stderr = (err as Error & { stderr?: string })?.stderr ?? "";
    const message = (err as Error).message ?? "";
    // Distinguish "not authenticated" from other errors.
    if (
      message.includes("not logged in") ||
      message.includes("no active account") ||
      stderr.includes("not logged in") ||
      stderr.includes("no active account")
    ) {
      return {
        authenticated: false,
        detail: "asc is not authenticated — run `asc auth login` first",
      };
    }
    return {
      authenticated: false,
      detail: `asc auth check failed: ${message}`,
    };
  }
}
