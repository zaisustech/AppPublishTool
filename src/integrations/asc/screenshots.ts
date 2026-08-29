import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";

export type { AscCommandExecutor };

export interface AscScreenshotUploadResult {
  uploaded: boolean;
  detail?: string;
  uploadedCount?: number;
  skippedCount?: number;
}

export interface AscScreenshotValidateResult {
  valid: boolean;
  issues: string[];
}

/**
 * Validates screenshot files locally before upload using `asc screenshots validate`.
 */
export async function validateScreenshots(
  path: string,
  deviceType: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscScreenshotValidateResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["screenshots", "validate", "--path", path, "--device-type", deviceType, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    return {
      valid: true,
      issues: [],
    };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const parsed = JSON.parse(capturedStdout);
        if (Array.isArray(parsed)) {
          return {
            valid: false,
            issues: parsed.map((i: { message?: string }) => i.message ?? JSON.stringify(i)),
          };
        }
      } catch {
        // Fall through
      }
    }
    return {
      valid: false,
      issues: [`Validation failed: ${(err as Error).message}`],
    };
  }
}

/**
 * Uploads screenshots to App Store Connect using `asc screenshots upload`.
 * Supports both single localization and fan-out mode.
 */
export async function uploadScreenshots(
  options: {
    appId?: string;
    version?: string;
    versionLocalizationId?: string;
    path: string;
    deviceType: string;
    confirm?: boolean;
    replace?: boolean;
    skipExisting?: boolean;
    dryRun?: boolean;
  },
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<AscScreenshotUploadResult> {
  const args = [
    "screenshots", "upload",
    "--path", options.path,
    "--device-type", options.deviceType,
    "--output", "json",
  ];

  if (options.appId) {
    args.push("--app", options.appId);
  }
  if (options.version) {
    args.push("--version", options.version);
  }
  if (options.versionLocalizationId) {
    args.push("--version-localization", options.versionLocalizationId);
  }
  if (options.replace) {
    args.push("--replace");
    // --confirm is only valid with --replace
    if (options.confirm) {
      args.push("--confirm");
    }
  }
  if (options.skipExisting) {
    args.push("--skip-existing");
  }
  if (options.dryRun) {
    args.push("--dry-run");
  }

  try {
    const { stdout } = await executor("asc", args, {});
    const parsed = JSON.parse(stdout);
    return {
      uploaded: true,
      detail: `Screenshots uploaded successfully`,
      uploadedCount: parsed.uploadedCount ?? parsed.count,
      skippedCount: parsed.skippedCount,
    };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const parsed = JSON.parse(capturedStdout);
        const issues = parsed.issues ?? parsed.errors ?? [];
        if (Array.isArray(issues) && issues.length > 0) {
          const summary = issues
            .map((i: { message?: string }) => i.message ?? JSON.stringify(i))
            .join("; ");
          return { uploaded: false, detail: `Upload failed — validation issues: ${summary}` };
        }
      } catch {
        // Fall through
      }
    }
    return { uploaded: false, detail: `Upload failed: ${(err as Error).message}` };
  }
}

/**
 * Lists screenshots for a version localization.
 */
export async function listScreenshots(
  versionLocalizationId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<Array<{ id: string; fileName?: string; deviceType?: string }>> {
  try {
    const { stdout } = await executor(
      "asc",
      ["screenshots", "list", "--version-localization", versionLocalizationId, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed : parsed.data ?? [];
  } catch {
    return [];
  }
}

/**
 * Lists supported screenshot device types.
 */
export async function listDeviceTypes(
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<Array<{ id: string; name?: string }>> {
  try {
    const { stdout } = await executor(
      "asc",
      ["screenshots", "sizes", "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Resolves the primary locale's version-localization ID for a given app version.
 */
export async function resolvePrimaryLocaleId(
  appId: string,
  versionId: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<string | null> {
  try {
    const { stdout } = await executor(
      "asc",
      ["localizations", "list", "--version", versionId, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    const localizations = parsed.data ?? [];
    // The first localization is typically the primary one
    if (localizations.length > 0) {
      return localizations[0].id;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the version ID from an app ID and version string.
 */
export async function resolveVersionId(
  appId: string,
  versionString: string,
  executor: AscCommandExecutor = defaultAscCommandExecutor
): Promise<string | null> {
  try {
    const { stdout } = await executor(
      "asc",
      ["versions", "list", "--app", appId, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    const versions = parsed.data ?? [];
    const match = versions.find((v: { attributes?: { versionString?: string } }) =>
      v.attributes?.versionString === versionString
    );
    return match?.id ?? null;
  } catch {
    return null;
  }
}
