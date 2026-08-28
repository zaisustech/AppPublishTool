import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";

export interface AscPublishToAppStoreResult {
  started: boolean;
  detail?: string;
}

/**
 * Uploads an existing IPA to App Store Connect without creating a review submission.
 * Mutating only when confirm=true.
 */
export async function publishIpaToAppStore(
  appId: string,
  versionString: string,
  ipaPath: string,
  confirm: boolean,
  executor: AscCommandExecutor = defaultAscCommandExecutor,
  cwd?: string
): Promise<AscPublishToAppStoreResult> {
  if (!confirm) {
    return {
      started: false,
      detail: `Would upload IPA ${ipaPath} to App Store Connect for app ${appId} version ${versionString}`,
    };
  }

  const args = [
    "publish", "appstore",
    "--app", appId,
    "--ipa", ipaPath,
    "--version", versionString,
    "--confirm",
  ];

  try {
    await executor("asc", args, cwd ? { cwd } : {});
    return {
      started: true,
      detail: `IPA upload started for App Store Connect app ${appId} version ${versionString}`,
    };
  } catch (err) {
    return {
      started: false,
      detail: `Failed to upload IPA to App Store Connect: ${(err as Error).message}`,
    };
  }
}

export async function publishProjectToAppStore(
  appId: string,
  versionString: string,
  target: { workspace?: string; project?: string; scheme: string },
  confirm: boolean,
  executor: AscCommandExecutor = defaultAscCommandExecutor,
  cwd?: string
): Promise<AscPublishToAppStoreResult> {
  if (!confirm) {
    return {
      started: false,
      detail: `Would build and upload iOS app for App Store Connect app ${appId} version ${versionString} using scheme ${target.scheme}`,
    };
  }

  const args = [
    "publish", "appstore",
    "--app", appId,
    "--version", versionString,
    "--scheme", target.scheme,
    "--confirm",
  ];

  if (target.workspace) {
    args.push("--workspace", target.workspace);
  } else if (target.project) {
    args.push("--project", target.project);
  }

  try {
    await executor("asc", args, cwd ? { cwd } : {});
    return {
      started: true,
      detail: `Local iOS build and App Store upload started for app ${appId} version ${versionString} using scheme ${target.scheme}`,
    };
  } catch (err) {
    return {
      started: false,
      detail: `Failed to build and upload iOS app to App Store Connect: ${(err as Error).message}`,
    };
  }
}
