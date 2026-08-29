import { GpcCommandExecutor, defaultGpcCommandExecutor } from "./toolCheck.js";
import { FactStatus } from "../../shared/types.js";

export interface GpcFindAppResult {
  found: boolean;
  packageName?: string;
  appName?: string;
  detail?: string;
  refusal?: string;
}

/**
 * Looks up an existing Google Play Console app record by package name,
 * using `gpc apps details --app <package>`. Read-only — never creates
 * an app record (the Play Developer API has no such endpoint).
 *
 * Returns a refusal (without calling `gpc`) when the fact status is not VERIFIED.
 */
export async function findGpcApp(
  packageName: string,
  factStatus: FactStatus,
  executor: GpcCommandExecutor = defaultGpcCommandExecutor,
  serviceAccountPath?: string
): Promise<GpcFindAppResult> {
  if (factStatus !== "VERIFIED") {
    return {
      found: false,
      refusal: `Package name status is ${factStatus}, must be VERIFIED before lookup`,
    };
  }

  const args = ["apps", "details", "--app", packageName];
  if (serviceAccountPath) {
    args.push("--service-account", serviceAccountPath);
  }

  try {
    const { stdout } = await executor("gpc", args, {});
    const details = JSON.parse(stdout) as { title?: string; packageName?: string };

    return {
      found: true,
      packageName,
      appName: details.title,
      detail: `Found existing app: ${details.title ?? packageName}`,
    };
  } catch (err) {
    const message = (err as Error).message ?? "";
    if (message.includes("unknown command 'details'")) {
      try {
        const fallbackArgs = ["apps", "info", packageName];
        const { stdout } = await executor("gpc", fallbackArgs, {});
        const normalized = stdout.trim();
        const appName = normalized.includes("\n") ? undefined : normalized;
        return {
          found: true,
          packageName,
          appName,
          detail: `Found existing app: ${appName ?? packageName}`,
        };
      } catch (fallbackErr) {
        const fallbackMessage = (fallbackErr as Error).message ?? "";
        return {
          found: false,
          packageName,
          detail: `Failed to query Play Console: ${fallbackMessage}`,
        };
      }
    }
    // gpc typically exits non-zero when the app is not found
    if (
      message.includes("not found") ||
      message.includes("NOT_FOUND") ||
      message.includes("does not exist")
    ) {
      return {
        found: false,
        packageName,
        detail: `No Play Console app found with package name ${packageName} — app creation is a manual Play Console step`,
      };
    }
    return {
      found: false,
      packageName,
      detail: `Failed to query Play Console: ${message}`,
    };
  }
}
