import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";
import { FactStatus } from "../../shared/types.js";

export interface AscFindAppResult {
  found: boolean;
  bundleIdentifier?: string;
  appName?: string;
  detail?: string;
  refusal?: string;
}

/**
 * Looks up an existing App Store Connect app record by bundle identifier,
 * using `asc apps list` and matching by bundle ID. Read-only — never
 * creates an app record.
 *
 * Returns a refusal (without calling `asc`) when the fact status is not VERIFIED.
 */
export async function findAscApp(
  bundleIdentifier: string,
  factStatus: FactStatus,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscFindAppResult> {
  if (factStatus !== "VERIFIED") {
    return {
      found: false,
      refusal: `Bundle identifier status is ${factStatus}, must be VERIFIED before lookup`,
    };
  }

  try {
    const { stdout } = await executor("asc", ["apps", "list", "--output", "json"], {});
    const apps = JSON.parse(stdout) as Array<{
      bundleId?: string;
      name?: string;
      bundleIdentifier?: string;
    }>;

    const match = apps.find(
      (app) =>
        app.bundleId === bundleIdentifier ||
        app.bundleIdentifier === bundleIdentifier
    );

    if (match) {
      return {
        found: true,
        bundleIdentifier,
        appName: match.name,
        detail: `Found existing app: ${match.name ?? bundleIdentifier}`,
      };
    }

    return {
      found: false,
      bundleIdentifier,
      detail: `No ASC app found with bundle identifier ${bundleIdentifier}`,
    };
  } catch (err) {
    return {
      found: false,
      bundleIdentifier,
      detail: `Failed to query ASC apps: ${(err as Error).message}`,
    };
  }
}
