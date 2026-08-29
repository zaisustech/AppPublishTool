import { promises as fs } from "node:fs";
import path from "node:path";
import {
  AppStoreStage,
  AscPublishStatusCode,
  checkAscAuth,
  AscCommandExecutor,
  createPathSafeBuildRoot,
  detectLocalIosBuildTarget,
  ensureDevelopmentTeam,
  findAscApp,
  findEditableVersion,
  patchHermesTarPathHandling,
  publishIpaToAppStore,
  publishProjectToAppStore,
  validateLocalIosReleaseBundling,
  XcodeListExecutor,
} from "../integrations/asc/index.js";
import { resolveExpoConfig, ExpoConfigExecutor } from "../discovery/expoConfig.js";
import { checkEasAuth, EasCommandExecutor } from "../integrations/eas/auth.js";
import { Platform, startBuild } from "../integrations/eas/build.js";
import { readEasState, writeEasState } from "../state/easState.js";

export type BuildMode = "eas" | "app-store";

export interface BuildOptions {
  root: string;
  profile?: string;
  platform?: Platform;
  mode?: BuildMode;
  ipaPath?: string;
  workspacePath?: string;
  projectPath?: string;
  scheme?: string;
  teamId?: string;
  uploadOnly?: boolean;
  verbose?: boolean;
  onStage?: (stage: AppStoreStage, line?: string) => void;
  confirm?: boolean;
  easExecutor?: EasCommandExecutor;
  ascExecutor?: AscCommandExecutor;
  expoConfigExecutor?: ExpoConfigExecutor;
  xcodeListExecutor?: XcodeListExecutor;
}

export interface BuildResult {
  dryRun: boolean;
  buildId?: string;
  profile: string;
  mode: BuildMode;
  authenticated: boolean;
  authProvider: "EAS" | "ASC";
  statusCode?: AscPublishStatusCode;
  stages?: AppStoreStage[];
  uploaded?: boolean;
  authDetail?: string;
  detail?: string;
}

async function discoverLocalIosMetadataVersionString(root: string): Promise<string | null> {
  const versionRoot = path.join(root, "store", "ios", "metadata", "version");
  try {
    const entries = await fs.readdir(versionRoot, { withFileTypes: true });
    const versions = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    return versions.length === 1 ? versions[0] : null;
  } catch {
    return null;
  }
}

/**
 * Runs `zapp build` — either as a dry-run (no --confirm) or confirmed.
 * Without --confirm: reports what would be built, calling no mutating operation.
 * With --confirm: checks EAS auth, starts the build, returns immediately.
 */
export async function runBuild(options: BuildOptions): Promise<BuildResult> {
  const {
    root,
    profile = "production",
    platform = "ios",
    mode = "eas",
    ipaPath,
    workspacePath,
    projectPath,
    scheme,
    teamId,
    uploadOnly = false,
    verbose = false,
    onStage,
    confirm = false,
    easExecutor,
    ascExecutor,
    expoConfigExecutor,
    xcodeListExecutor,
  } = options;

  if (mode === "app-store") {
    if (platform !== "ios") {
      return {
        dryRun: !confirm,
        profile,
        mode,
        authenticated: false,
        authProvider: "ASC",
        detail: `Build mode "app-store" is only supported for iOS`,
      };
    }

    const authResult = await checkAscAuth(ascExecutor);

    let localBuildTarget:
      | { workspace?: string; project?: string; scheme: string }
      | undefined;

    if (!ipaPath) {
      if (scheme && (workspacePath || projectPath)) {
        localBuildTarget = {
          workspace: workspacePath,
          project: projectPath,
          scheme,
        };
      } else {
        const detected = await detectLocalIosBuildTarget(root, xcodeListExecutor);
        if (detected.found && detected.target) {
          localBuildTarget = detected.target;
        } else {
          return {
            dryRun: !confirm,
            profile,
            mode,
            authenticated: authResult.authenticated,
            authProvider: "ASC",
            authDetail: authResult.detail,
            detail: detected.detail ?? `App Store mode requires --ipa <path> or a detectable iOS workspace/project + scheme`,
          };
        }
      }
    }

    if (!ipaPath && !localBuildTarget) {
      return {
        dryRun: !confirm,
        profile,
        mode,
        authenticated: authResult.authenticated,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: `App Store mode requires --ipa <path> or a detectable iOS workspace/project + scheme`,
      };
    }

    const releaseBundlingValidation = !ipaPath && localBuildTarget
      ? await validateLocalIosReleaseBundling(localBuildTarget)
      : { valid: true as const };

    if (!releaseBundlingValidation.valid) {
      return {
        dryRun: !confirm,
        profile,
        mode,
        authenticated: authResult.authenticated,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: releaseBundlingValidation.detail,
      };
    }

    if (!confirm) {
      return {
        dryRun: true,
        profile,
        mode,
        authenticated: authResult.authenticated,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: authResult.authenticated
          ? ipaPath
            ? uploadOnly
              ? `Would upload IPA ${ipaPath} to App Store Connect without attaching/publishing it`
              : `Would upload IPA ${ipaPath} to App Store Connect`
            : uploadOnly
              ? `Would build an IPA for App Store Connect using scheme ${localBuildTarget!.scheme}; upload-only currently requires --ipa`
              : `Would build and upload iOS app to App Store Connect using scheme ${localBuildTarget!.scheme}`
          : ipaPath
            ? uploadOnly
              ? `Would upload IPA ${ipaPath} to App Store Connect without attaching/publishing it (ASC not authenticated)`
              : `Would upload IPA ${ipaPath} to App Store Connect (ASC not authenticated)`
            : uploadOnly
              ? `Would build an IPA for App Store Connect using scheme ${localBuildTarget!.scheme}; upload-only currently requires --ipa`
              : `Would build and upload iOS app to App Store Connect using scheme ${localBuildTarget!.scheme} (ASC not authenticated)`,
      };
    }

    if (!authResult.authenticated) {
      return {
        dryRun: false,
        profile,
        mode,
        authenticated: false,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: `ASC authentication required: ${authResult.detail}`,
      };
    }

    const configResult = await resolveExpoConfig(root, expoConfigExecutor);
    const bundleIdentifier = configResult.config?.ios?.bundleIdentifier;
    const resolvedTeamId = teamId ?? (typeof configResult.config?.ios?.appleTeamId === "string"
      ? configResult.config.ios.appleTeamId
      : undefined);
    const expoVersionString = typeof configResult.config?.version === "string" ? configResult.config.version : undefined;
    const metadataVersionString = await discoverLocalIosMetadataVersionString(root);

    if (!bundleIdentifier) {
      return {
        dryRun: false,
        profile,
        mode,
        authenticated: true,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: configResult.error
          ? `Could not resolve Expo config: ${configResult.error}`
          : `No ios.bundleIdentifier found in resolved Expo config`,
      };
    }

    if (localBuildTarget && resolvedTeamId) {
      const signingResult = await ensureDevelopmentTeam(localBuildTarget, resolvedTeamId);
      if (!signingResult.updated && signingResult.detail?.startsWith("Failed")) {
        return {
          dryRun: false,
          profile,
          mode,
          authenticated: true,
          authProvider: "ASC",
          authDetail: authResult.detail,
          detail: signingResult.detail,
        };
      }
    }

    if (localBuildTarget && root.includes(" ")) {
      await patchHermesTarPathHandling(root);
    }

    const appResult = await findAscApp(bundleIdentifier, "VERIFIED", ascExecutor);
    if (!appResult.found || !appResult.appId) {
      return {
        dryRun: false,
        profile,
        mode,
        authenticated: true,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: appResult.detail ?? appResult.refusal ?? `No App Store Connect app found for ${bundleIdentifier}`,
      };
    }

    const editableVersion = await findEditableVersion(appResult.appId, ascExecutor);
    const versionString =
      editableVersion.found && editableVersion.versionString
        ? editableVersion.versionString
        : metadataVersionString ?? expoVersionString;

    if (!versionString) {
      return {
        dryRun: false,
        profile,
        mode,
        authenticated: true,
        authProvider: "ASC",
        authDetail: authResult.detail,
        detail: editableVersion.detail?.startsWith("Failed")
          ? `${editableVersion.detail}; no local iOS App Store version found in metadata or resolved Expo config`
          : `No iOS App Store version found in App Store Connect, local metadata, or resolved Expo config`,
        statusCode: "existing_version_not_editable",
      };
    }

    let publishResult;
    if (ipaPath) {
      publishResult = await publishIpaToAppStore(
        appResult.appId,
        versionString,
        ipaPath,
        true,
        ascExecutor,
        undefined,
        {
          uploadOnly,
          verbose,
          onStage: onStage ? (event) => onStage(event.stage, event.line) : undefined,
        }
      );
    } else {
      const pathSafeRoot = await createPathSafeBuildRoot(root);
      const mappedTarget = {
        workspace: localBuildTarget!.workspace?.replace(root, pathSafeRoot.root),
        project: localBuildTarget!.project?.replace(root, pathSafeRoot.root),
        scheme: localBuildTarget!.scheme,
      };

      try {
        publishResult = await publishProjectToAppStore(
          appResult.appId,
          versionString,
          mappedTarget,
          true,
          ascExecutor,
          pathSafeRoot.root,
          {
            uploadOnly,
            verbose,
            onStage: onStage ? (event) => onStage(event.stage, event.line) : undefined,
          }
        );
      } finally {
        await pathSafeRoot.cleanup();
      }
    }

    return {
      dryRun: false,
      profile,
      mode,
      authenticated: true,
      authProvider: "ASC",
      authDetail: authResult.detail,
      statusCode: publishResult.code,
      stages: publishResult.stages,
      uploaded: publishResult.uploaded,
      detail: publishResult.detail,
    };
  }

  // Always check EAS auth status for reporting
  const authResult = await checkEasAuth(easExecutor);

  if (!confirm) {
    return {
      dryRun: true,
      profile,
      mode,
      authenticated: authResult.authenticated,
      authProvider: "EAS",
      authDetail: authResult.detail,
      detail: authResult.authenticated
        ? `Would start ${platform === "ios" ? "iOS" : "Android"} build with profile "${profile}"`
        : `Would start ${platform === "ios" ? "iOS" : "Android"} build with profile "${profile}" (EAS not authenticated)`,
    };
  }

  // Confirm path: block if not authenticated
  if (!authResult.authenticated) {
    return {
      dryRun: false,
      profile,
      mode,
      authenticated: false,
      authProvider: "EAS",
      authDetail: authResult.detail,
      detail: `EAS authentication required: ${authResult.detail}`,
    };
  }

  // Start the build
  const buildResult = await startBuild(profile, easExecutor, platform);

  // Persist the build ID
  const state = await readEasState(root);
  await writeEasState(root, {
    ...state,
    [platform]: {
      ...state[platform as keyof typeof state],
      lastBuildId: buildResult.buildId,
    },
  });

  return {
    dryRun: false,
    buildId: buildResult.buildId,
    profile,
    mode,
    authenticated: true,
    authProvider: "EAS",
    authDetail: authResult.detail,
    detail: buildResult.detail,
  };
}
