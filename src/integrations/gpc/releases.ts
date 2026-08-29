import { GpcCommandExecutor, defaultGpcCommandExecutor } from "./toolCheck.js";

export interface GpcUploadReleaseOptions {
  packageName: string;
  filePath: string;
  track: string;
  serviceAccountPath?: string;
  validateOnly?: boolean;
}

export interface GpcUploadReleaseResult {
  versionCode?: string;
  track: string;
  detail: string;
}

function extractVersionCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const record = payload as Record<string, unknown>;
  for (const key of ["versionCode", "version_code"]) {
    const value = record[key];
    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
  }
  return undefined;
}

/**
 * Uploads a local AAB/APK to Google Play via `gpc releases upload`.
 * When validateOnly=true, GPC performs server-side validation and discards the edit.
 */
export async function uploadRelease(
  options: GpcUploadReleaseOptions,
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcUploadReleaseResult> {
  const args = [
    "--app",
    options.packageName,
    "--json",
    "--no-interactive",
    "--yes",
    "releases",
    "upload",
    options.filePath,
    "--track",
    options.track,
  ];
  if (options.serviceAccountPath) {
    args.push("--service-account", options.serviceAccountPath);
  }
  if (options.validateOnly) {
    args.push("--validate-only");
  }

  const { stdout } = await executor("gpc", args, {});
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return {
      track: options.track,
      detail: stdout.trim() || `Uploaded ${options.filePath} to Google Play track ${options.track}`,
    };
  }

  const versionCode = extractVersionCode(parsed);
  return {
    versionCode,
    track: options.track,
    detail: options.validateOnly
      ? `Validated ${options.filePath} for Google Play track ${options.track}${versionCode ? ` (version code ${versionCode})` : ""}`
      : `Uploaded ${options.filePath} to Google Play track ${options.track}${versionCode ? ` (version code ${versionCode})` : ""}`,
  };
}
