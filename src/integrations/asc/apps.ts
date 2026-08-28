import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";
import { FactStatus } from "../../shared/types.js";
import { unwrapAscFlatList } from "./response.js";

export interface AscFindAppResult {
  found: boolean;
  appId?: string;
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
    const { stdout } = await executor(
      "asc",
      ["apps", "list", "--bundle-id", bundleIdentifier, "--paginate", "--output", "json"],
      {}
    );
    const apps = unwrapAscFlatList<{
      bundleId?: string;
      name?: string;
      bundleIdentifier?: string;
    }>(JSON.parse(stdout));

    const match = apps.find(
      (app) =>
        app.bundleId === bundleIdentifier ||
        app.bundleIdentifier === bundleIdentifier
    );

    if (match) {
      return {
        found: true,
        appId: match.id,
        bundleIdentifier,
        appName: match.name,
        detail: `Found existing app: ${match.name ?? bundleIdentifier}${match.id ? ` (ID: ${match.id})` : ""}`,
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
