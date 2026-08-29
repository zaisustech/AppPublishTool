import { GpcCommandExecutor, defaultGpcCommandExecutor } from "./toolCheck.js";

export interface GpcScreenshotUploadResult {
  uploaded: boolean;
  detail?: string;
  uploadedCount?: number;
}

export interface GpcScreenshotSyncResult {
  synced: boolean;
  detail?: string;
  uploadedCount?: number;
  deletedCount?: number;
}

/**
 * Syncs local screenshot images to Google Play using `gpc listings images sync`.
 * Uploads only changed images by SHA-256 hash comparison.
 */
export async function syncScreenshots(
  options: {
    packageName: string;
    dir: string;
    lang?: string;
    type?: string;
    delete?: boolean;
    dryRun?: boolean;
  },
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcScreenshotSyncResult> {
  const args = [
    "listings", "images", "sync",
    "--app", options.packageName,
    "--dir", options.dir,
    "--output", "json",
  ];

  if (options.lang) args.push("--lang", options.lang);
  if (options.type) args.push("--type", options.type);
  if (options.delete) args.push("--delete");
  if (options.dryRun) args.push("--dry-run");

  try {
    const { stdout } = await executor("gpc", args, {});
    const parsed = JSON.parse(stdout);
    return {
      synced: true,
      detail: "Screenshots synced successfully",
      uploadedCount: parsed.uploadedCount ?? parsed.count,
      deletedCount: parsed.deletedCount,
    };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const issues = JSON.parse(capturedStdout);
        if (Array.isArray(issues) && issues.length > 0) {
          const summary = issues
            .map((i: { message?: string }) => i.message ?? JSON.stringify(i))
            .join("; ");
          return { synced: false, detail: `Sync failed — validation issues: ${summary}` };
        }
      } catch {
        // Fall through
      }
    }
    return { synced: false, detail: `Sync failed: ${(err as Error).message}` };
  }
}

/**
 * Uploads a single screenshot image to Google Play using `gpc listings images upload`.
 */
export async function uploadScreenshot(
  options: {
    packageName: string;
    file: string;
    lang: string;
    type: string;
    dryRun?: boolean;
  },
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<GpcScreenshotUploadResult> {
  const args = [
    "listings", "images", "upload",
    options.file,
    "--app", options.packageName,
    "--lang", options.lang,
    "--type", options.type,
    "--output", "json",
  ];

  if (options.dryRun) args.push("--dry-run");

  try {
    const { stdout } = await executor("gpc", args, {});
    const parsed = JSON.parse(stdout);
    return {
      uploaded: true,
      detail: "Screenshot uploaded successfully",
    };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const issues = JSON.parse(capturedStdout);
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
 * Lists screenshots for a language and type from Google Play.
 */
export async function listScreenshots(
  packageName: string,
  lang: string,
  type: string,
  executor: GpcCommandExecutor = defaultGpcCommandExecutor
): Promise<Array<{ id: string; fileName?: string }>> {
  try {
    const { stdout } = await executor(
      "gpc",
      ["listings", "images", "list", "--app", packageName, "--lang", lang, "--type", type, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
