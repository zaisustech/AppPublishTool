import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";

export interface AscAuthResult {
  authenticated: boolean;
  account?: string;
  detail?: string;
}

interface AscAuthStatusCredential {
  name?: string;
  keyId?: string;
  isDefault?: boolean;
  storedIn?: string;
  validation?: string;
}

interface AscAuthStatusResponse {
  credentials?: AscAuthStatusCredential[];
}

/**
 * Wraps `asc auth status --validate` to determine whether the `asc` CLI has
 * an active, working authenticated session. Read-only — creates, modifies,
 * or deletes nothing (`--validate` only checks the stored key against the
 * real ASC API, it does not mutate any credential or resource).
 *
 * `asc auth check` (an earlier, incorrect guess at the command name) does
 * not exist on the real CLI — confirmed by running it directly against a
 * real `asc` installation, which reports "unknown command `asc auth
 * check`" and points to `asc auth status` instead.
 */
export async function checkAscAuth(
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscAuthResult> {
  try {
    const { stdout } = await executor("asc", ["auth", "status", "--validate", "--output", "json"], {});
    const parsed = JSON.parse(stdout) as AscAuthStatusResponse;
    const credentials = parsed.credentials ?? [];
    const active = credentials.find((c) => c.isDefault) ?? credentials[0];

    if (!active) {
      return {
        authenticated: false,
        detail: "asc has no stored credentials — run `asc auth login` first",
      };
    }
    if (active.validation && active.validation !== "works") {
      return {
        authenticated: false,
        account: active.name,
        detail: `asc credential "${active.name}" failed validation: ${active.validation}`,
      };
    }
    return {
      authenticated: true,
      account: active.name,
      detail: `authenticated as "${active.name}"${active.validation ? ` (validated: ${active.validation})` : ""}`,
    };
  } catch (err) {
    const message = (err as Error).message ?? "";
    return {
      authenticated: false,
      detail: `asc auth status failed: ${message}`,
    };
  }
}
