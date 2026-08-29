import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { AscCommandExecutor, defaultAscCommandExecutor } from "./toolCheck.js";

export type AppStoreStage =
  | "archive"
  | "export"
  | "upload"
  | "waiting-for-build"
  | "attach-to-version";

export type AscPublishStatusCode =
  | "upload_succeeded_but_attach_failed"
  | "build_uploaded_missing_compliance"
  | "existing_version_not_editable"
  | "upload_only_requires_api_key"
  | "upload_only_requires_ipa"
  | "ios_submit_not_supported"
  | "asc_publish_failed";

export interface AppStoreStageEvent {
  stage: AppStoreStage;
  line: string;
}

export interface AscPublishOptions {
  cwd?: string;
  verbose?: boolean;
  onStage?: (event: AppStoreStageEvent) => void;
  uploadOnly?: boolean;
}

export interface AscPublishToAppStoreResult {
  started: boolean;
  detail?: string;
  code?: AscPublishStatusCode;
  uploaded?: boolean;
  stages?: AppStoreStage[];
}

interface RunCommandStreamingResult {
  stdout: string;
  stderr: string;
}

function parseStage(line: string): AppStoreStage | null {
  if (line.includes("ARCHIVE SUCCEEDED") || line.includes("xcodebuild") || line.includes("Command line invocation:")) {
    return "archive";
  }
  if (line.includes("EXPORT SUCCEEDED") || line.includes("Exported ")) {
    return "export";
  }
  if (line.includes("Uploading ") || line.includes("Upload committed in App Store Connect.")) {
    return "upload";
  }
  if (line.includes("Waiting for build ")) {
    return "waiting-for-build";
  }
  if (line.includes("matched version") || line.includes("create a new version of the App")) {
    return "attach-to-version";
  }
  return null;
}

function classifyPublishFailure(output: string, message: string): { code: AscPublishStatusCode; detail: string; uploaded: boolean } {
  const uploaded = output.includes("Upload committed in App Store Connect.");
  if (uploaded && output.includes("You cannot create a new version of the App in the current state")) {
    return {
      code: "upload_succeeded_but_attach_failed",
      detail: "Upload succeeded, but attaching/publishing the build to the App Store version failed",
      uploaded,
    };
  }
  if (output.includes("MISSING_EXPORT_COMPLIANCE") || output.includes("Missing Compliance")) {
    return {
      code: "build_uploaded_missing_compliance",
      detail: "Build was uploaded, but App Store Connect requires export compliance before it can proceed",
      uploaded: true,
    };
  }
  if (message.includes("No iOS App Store version found") || message.includes("No editable App Store version")) {
    return {
      code: "existing_version_not_editable",
      detail: message,
      uploaded,
    };
  }
  return {
    code: "asc_publish_failed",
    detail: message,
    uploaded,
  };
}

function summarizeStages(output: string, onStage?: (event: AppStoreStageEvent) => void): AppStoreStage[] {
  const stages: AppStoreStage[] = [];
  const seen = new Set<AppStoreStage>();
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const stage = parseStage(line);
    if (!stage || seen.has(stage)) continue;
    seen.add(stage);
    stages.push(stage);
    onStage?.({ stage, line });
  }
  return stages;
}

async function runCommandStreaming(
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string>; onStage?: (event: AppStoreStageEvent) => void; verbose?: boolean }
): Promise<RunCommandStreamingResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: opts.cwd,
      env: opts.env ? { ...process.env, ...opts.env } : process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let pendingStdout = "";
    let pendingStderr = "";
    const seen = new Set<AppStoreStage>();

    const consume = (chunk: string, buffer: "stdout" | "stderr") => {
      if (buffer === "stdout") {
        stdout += chunk;
        pendingStdout += chunk;
      } else {
        stderr += chunk;
        pendingStderr += chunk;
      }

      const source = buffer === "stdout" ? pendingStdout : pendingStderr;
      const lines = source.split(/\r?\n/);
      const remaining = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (opts.verbose) {
          process.stdout.write(`${rawLine}\n`);
        }
        const stage = parseStage(line);
        if (stage && !seen.has(stage)) {
          seen.add(stage);
          opts.onStage?.({ stage, line });
        }
      }
      if (buffer === "stdout") {
        pendingStdout = remaining;
      } else {
        pendingStderr = remaining;
      }
    };

    child.stdout.on("data", (chunk) => consume(chunk.toString(), "stdout"));
    child.stderr.on("data", (chunk) => consume(chunk.toString(), "stderr"));
    child.on("error", reject);
    child.on("close", (code) => {
      if (pendingStdout.trim()) {
        const line = pendingStdout.trim();
        if (opts.verbose) process.stdout.write(`${line}\n`);
        const stage = parseStage(line);
        if (stage && !seen.has(stage)) {
          seen.add(stage);
          opts.onStage?.({ stage, line });
        }
      }
      if (pendingStderr.trim()) {
        const line = pendingStderr.trim();
        if (opts.verbose) process.stdout.write(`${line}\n`);
        const stage = parseStage(line);
        if (stage && !seen.has(stage)) {
          seen.add(stage);
          opts.onStage?.({ stage, line });
        }
      }
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const error = new Error(`Command failed: ${command} ${args.join(" ")}`);
      Object.assign(error, { stdout, stderr });
      reject(error);
    });
  });
}

function resolveUploadAuth():
  | { apiKeyId: string; issuerId: string; privateKeyPath?: string }
  | null {
  const apiKeyId = process.env.APP_STORE_CONNECT_API_KEY_ID ?? process.env.ASC_API_KEY_ID;
  const issuerId = process.env.APP_STORE_CONNECT_ISSUER_ID ?? process.env.ASC_ISSUER_ID;
  const privateKeyPath = process.env.APP_STORE_CONNECT_PRIVATE_KEY_PATH ?? process.env.ASC_PRIVATE_KEY_PATH;

  if (!apiKeyId || !issuerId) {
    return null;
  }

  return {
    apiKeyId,
    issuerId,
    privateKeyPath,
  };
}

async function uploadIpaOnly(
  ipaPath: string,
  opts: AscPublishOptions = {}
): Promise<AscPublishToAppStoreResult> {
  const auth = resolveUploadAuth();
  if (!auth) {
    return {
      started: false,
      code: "upload_only_requires_api_key",
      detail: "Upload-only requires APP_STORE_CONNECT_API_KEY_ID and APP_STORE_CONNECT_ISSUER_ID (and optionally APP_STORE_CONNECT_PRIVATE_KEY_PATH)",
    };
  }

  const args = [
    "altool",
    "--upload-package", ipaPath,
    "--api-key", auth.apiKeyId,
    "--api-issuer", auth.issuerId,
    "--output-format", "json",
    "--show-progress",
  ];
  if (auth.privateKeyPath && existsSync(auth.privateKeyPath)) {
    args.push("--p8-file-path", auth.privateKeyPath);
  }
  if (opts.verbose) {
    args.push("--verbose");
  }

  try {
    await runCommandStreaming("xcrun", args, {
      cwd: opts.cwd,
      verbose: opts.verbose,
      onStage: opts.onStage,
    });
    return {
      started: true,
      uploaded: true,
      stages: ["upload"],
      detail: `IPA upload started for ${path.basename(ipaPath)}`,
    };
  } catch (err) {
    const output = `${(err as Error & { stdout?: string; stderr?: string }).stdout ?? ""}\n${(err as Error & { stdout?: string; stderr?: string }).stderr ?? ""}`;
    const classified = classifyPublishFailure(output, `Failed to upload IPA to App Store Connect: ${(err as Error).message}`);
    return {
      started: false,
      uploaded: classified.uploaded,
      code: classified.code,
      detail: classified.detail,
      stages: summarizeStages(output, opts.onStage),
    };
  }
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
  cwd?: string,
  opts: AscPublishOptions = {}
): Promise<AscPublishToAppStoreResult> {
  if (!confirm) {
    return {
      started: false,
      stages: opts.uploadOnly ? ["upload"] : [],
      detail: `Would upload IPA ${ipaPath} to App Store Connect for app ${appId} version ${versionString}`,
    };
  }

  if (opts.uploadOnly) {
    return uploadIpaOnly(ipaPath, { ...opts, cwd });
  }

  const args = [
    "publish", "appstore",
    "--app", appId,
    "--ipa", ipaPath,
    "--version", versionString,
    "--confirm",
  ];

  try {
    if (executor !== defaultAscCommandExecutor && !opts.onStage && !opts.verbose) {
      await executor("asc", args, cwd ? { cwd } : {});
      return {
        started: true,
        detail: `IPA upload started for App Store Connect app ${appId} version ${versionString}`,
      };
    }

    const { stdout, stderr } = await runCommandStreaming("asc", args, {
      cwd,
      verbose: opts.verbose,
      onStage: opts.onStage,
    });

    return {
      started: true,
      uploaded: stdout.includes("Upload committed in App Store Connect.") || stderr.includes("Upload committed in App Store Connect."),
      stages: summarizeStages(`${stdout}\n${stderr}`),
      detail: `IPA upload started for App Store Connect app ${appId} version ${versionString}`,
    };
  } catch (err) {
    const stdout = (err as Error & { stdout?: string }).stdout ?? "";
    const stderr = (err as Error & { stderr?: string }).stderr ?? "";
    const output = `${stdout}\n${stderr}`;
    const classified = classifyPublishFailure(output, `Failed to upload IPA to App Store Connect: ${(err as Error).message}`);
    return {
      started: false,
      uploaded: classified.uploaded,
      code: classified.code,
      stages: summarizeStages(output, opts.onStage),
      detail: classified.detail,
    };
  }
}

export async function publishProjectToAppStore(
  appId: string,
  versionString: string,
  target: { workspace?: string; project?: string; scheme: string },
  confirm: boolean,
  executor: AscCommandExecutor = defaultAscCommandExecutor,
  cwd?: string,
  opts: AscPublishOptions = {}
): Promise<AscPublishToAppStoreResult> {
  if (!confirm) {
    return {
      started: false,
      code: opts.uploadOnly ? "upload_only_requires_ipa" : undefined,
      stages: [],
      detail: `Would build and upload iOS app for App Store Connect app ${appId} version ${versionString} using scheme ${target.scheme}`,
    };
  }

  if (opts.uploadOnly) {
    return {
      started: false,
      code: "upload_only_requires_ipa",
      detail: "Upload-only currently requires --ipa so zapp can upload an existing exported IPA without triggering the full attach/publish flow",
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
    if (executor !== defaultAscCommandExecutor && !opts.onStage && !opts.verbose) {
      await executor("asc", args, cwd ? { cwd } : {});
      return {
        started: true,
        detail: `Local iOS build and App Store upload started for app ${appId} version ${versionString} using scheme ${target.scheme}`,
      };
    }

    const { stdout, stderr } = await runCommandStreaming("asc", args, {
      cwd,
      verbose: opts.verbose,
      onStage: opts.onStage,
    });

    return {
      started: true,
      uploaded: stdout.includes("Upload committed in App Store Connect.") || stderr.includes("Upload committed in App Store Connect."),
      stages: summarizeStages(`${stdout}\n${stderr}`),
      detail: `Local iOS build and App Store upload started for app ${appId} version ${versionString} using scheme ${target.scheme}`,
    };
  } catch (err) {
    const stdout = (err as Error & { stdout?: string }).stdout ?? "";
    const stderr = (err as Error & { stderr?: string }).stderr ?? "";
    const output = `${stdout}\n${stderr}`;
    const classified = classifyPublishFailure(output, `Failed to build and upload iOS app to App Store Connect: ${(err as Error).message}`);
    return {
      started: false,
      uploaded: classified.uploaded,
      code: classified.code,
      stages: summarizeStages(output, opts.onStage),
      detail: classified.detail,
    };
  }
}
