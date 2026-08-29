import { promises as fs } from "node:fs";
import { GpcCommandExecutor, defaultGpcCommandExecutor } from "./toolCheck.js";

export interface GpcAuthResult {
  authenticated: boolean;
  detail?: string;
}

interface ServiceAccountKeyShape {
  type?: string;
  client_email?: string;
  private_key?: string;
}

/**
 * Wraps `gpc` to determine whether a valid Google service-account credential
 * is configured and accepted. Read-only — creates, modifies, or deletes nothing.
 *
 * The Google Play Developer API (and therefore `gpc`) has no standalone
 * "check auth" endpoint — every real read operation requires a known app
 * package (see `gpc`'s own README: "Confirm the connection: gpc apps details
 * --app <package>"). So when a package name is known, this calls that same
 * read-only lookup to validate the credential live. When no package name is
 * available yet (e.g. before `zapp discover` has resolved one), this falls
 * back to local validation of the service-account key file's shape — it
 * cannot confirm Google accepts the credential, only that the file looks
 * like a usable service-account key.
 *
 * Requires `GPC_SERVICE_ACCOUNT_KEY_PATH` env var to be set, or a
 * `serviceAccountPath` argument.
 */
export async function checkGpcAuth(
  executor: GpcCommandExecutor = defaultGpcCommandExecutor,
  serviceAccountPath?: string,
  packageName?: string
): Promise<GpcAuthResult> {
  const keyPath = serviceAccountPath ?? process.env.GPC_SERVICE_ACCOUNT_KEY_PATH;

  if (!keyPath && packageName) {
    try {
      await executor("gpc", ["apps", "info", packageName], {});
      return {
        authenticated: true,
        detail: `gpc authenticated via active CLI profile (verified against ${packageName})`,
      };
    } catch (err) {
      const message = (err as Error).message ?? "";
      return {
        authenticated: false,
        detail: `GPC auth check failed: ${message || "no configured service-account path and active gpc profile lookup failed"}`,
      };
    }
  }

  if (!keyPath) {
    return {
      authenticated: false,
      detail: "No service-account key configured — run `zapp auth android` first",
    };
  }

  if (packageName) {
    try {
      await executor("gpc", ["apps", "details", "--app", packageName, "--service-account", keyPath], {});
      return {
        authenticated: true,
        detail: `service-account credential accepted (verified against ${packageName})`,
      };
    } catch (err) {
      const message = (err as Error).message ?? "";
      if (message.includes("not found") || message.includes("ENOENT")) {
        return {
          authenticated: false,
          detail: `service-account key file not found: ${keyPath}`,
        };
      }
      return {
        authenticated: false,
        detail: `GPC auth check failed: ${message}`,
      };
    }
  }

  // No package name yet — gpc has no package-independent read operation to
  // check auth against, so validate the key file's shape locally instead.
  let raw: string;
  try {
    raw = await fs.readFile(keyPath, "utf8");
  } catch {
    return {
      authenticated: false,
      detail: `service-account key file not found: ${keyPath}`,
    };
  }

  let key: ServiceAccountKeyShape;
  try {
    key = JSON.parse(raw) as ServiceAccountKeyShape;
  } catch {
    return {
      authenticated: false,
      detail: `service-account key file is not valid JSON: ${keyPath}`,
    };
  }

  if (key.type !== "service_account" || !key.client_email || !key.private_key) {
    return {
      authenticated: false,
      detail: `service-account key file is missing required fields (type/client_email/private_key): ${keyPath}`,
    };
  }

  return {
    authenticated: true,
    detail: "service-account key file looks valid (local check only — full verification requires a known Android package name)",
  };
}
