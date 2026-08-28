import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";
import { FactStatus } from "../../shared/types.js";
import { unwrapAscList } from "./response.js";

export interface AscBundleIdResult {
  found: boolean;
  identifier?: string;
  name?: string;
  detail?: string;
  refusal?: string;
}

/**
 * Looks up whether an ASC bundle ID already exists for the given identifier,
 * using `asc bundle-ids list --identifier <id> --platform ios`. Read-only —
 * never registers a bundle ID.
 *
 * Returns a refusal (without calling `asc`) when the fact status is not VERIFIED.
 */
export async function checkBundleId(
  identifier: string,
  factStatus: FactStatus,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscBundleIdResult> {
  if (factStatus !== "VERIFIED") {
    return {
      found: false,
      refusal: `Bundle identifier status is ${factStatus}, must be VERIFIED before lookup`,
    };
  }

  try {
    const { stdout } = await executor(
      "asc",
      ["bundle-ids", "list", "--identifier", identifier, "--platform", "ios", "--output", "json"],
      {}
    );
    const bundleIds = unwrapAscList<{
      identifier?: string;
      name?: string;
    }>(JSON.parse(stdout));

    const match = bundleIds.find((bid) => bid.identifier === identifier);

    if (match) {
      return {
        found: true,
        identifier,
        name: match.name,
        detail: `Existing bundle ID found: ${match.name ?? identifier}`,
      };
    }

    return {
      found: false,
      identifier,
      detail: `No bundle ID found for ${identifier}`,
    };
  } catch (err) {
    return {
      found: false,
      identifier,
      detail: `Failed to query bundle IDs: ${(err as Error).message}`,
    };
  }
}

/**
 * Registers a new ASC bundle ID for a verified, not-yet-registered identifier.
 * Calls checkBundleId first and refuses if a matching bundle ID already exists.
 *
 * This is a mutating operation — only callable from the apply capability's
 * --confirm-gated execution path.
 */
export async function createBundleId(
  identifier: string,
  name: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<{ created: boolean; identifier?: string; detail?: string }> {
  // Pre-creation guard: check existence first (defense in depth)
  const existing = await checkBundleId(identifier, "VERIFIED", executor);
  if (existing.found) {
    return {
      created: false,
      identifier,
      detail: `Bundle ID already exists: ${existing.name ?? identifier} — skipping creation`,
    };
  }
  if (existing.refusal) {
    return {
      created: false,
      identifier,
      detail: existing.refusal,
    };
  }

  try {
    await executor(
      "asc",
      ["bundle-ids", "create", "--name", name, "--identifier", identifier, "--platform", "ios"],
      {}
    );
    return {
      created: true,
      identifier,
      detail: `Bundle ID registered: ${identifier}`,
    };
  } catch (err) {
    return {
      created: false,
      identifier,
      detail: `Failed to create bundle ID: ${(err as Error).message}`,
    };
  }
}
