import { execFile } from "node:child_process";

type CommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string; env?: Record<string, string> }
) => Promise<{ stdout: string }>;

const defaultExecutor: CommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, env: opts.env, maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        Object.assign(error, { stdout, stderr });
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

export interface PrivacyDeclaration {
  appDoesNotCollectData: boolean;
}

export interface PrivacyPullResult {
  pulled: boolean;
  declaration?: Record<string, unknown>;
  detail?: string;
}

export interface PrivacyApplyResult {
  applied: boolean;
  detail?: string;
}

export interface PrivacyPublishResult {
  published: boolean;
  detail?: string;
}

/**
 * Pulls current privacy declaration from App Store Connect via asc web privacy pull.
 */
export async function pullPrivacy(
  appId: string,
  executor: CommandExecutor = defaultExecutor
): Promise<PrivacyPullResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["web", "privacy", "pull", "--app", appId, "--output", "json"],
      {}
    );
    const parsed = JSON.parse(stdout);
    return { pulled: true, declaration: parsed, detail: "Privacy declaration pulled" };
  } catch (err) {
    const capturedStdout = (err as { stdout?: string }).stdout;
    if (capturedStdout) {
      try {
        const parsed = JSON.parse(capturedStdout);
        return { pulled: true, declaration: parsed, detail: "Privacy declaration pulled" };
      } catch {
        // Fall through
      }
    }
    return { pulled: false, detail: `Failed to pull privacy: ${(err as Error).message}` };
  }
}

/**
 * Plans privacy declaration changes (no data collection) via asc web privacy plan.
 */
export async function planPrivacy(
  appId: string,
  declarationFile: string,
  executor: CommandExecutor = defaultExecutor
): Promise<PrivacyApplyResult> {
  try {
    const { stdout } = await executor(
      "asc",
      ["web", "privacy", "plan", "--app", appId, "--file", declarationFile, "--output", "json"],
      {}
    );
    return { applied: true, detail: "Privacy plan created" };
  } catch (err) {
    return { applied: false, detail: `Privacy plan failed: ${(err as Error).message}` };
  }
}

/**
 * Applies privacy declaration changes via asc web privacy apply.
 */
export async function applyPrivacy(
  appId: string,
  declarationFile: string,
  confirm: boolean,
  executor: CommandExecutor = defaultExecutor
): Promise<PrivacyApplyResult> {
  if (!confirm) {
    return { applied: false, detail: "Confirmation required to apply privacy declaration" };
  }

  try {
    const { stdout } = await executor(
      "asc",
      ["web", "privacy", "apply", "--app", appId, "--file", declarationFile, "--output", "json"],
      {}
    );
    return { applied: true, detail: "Privacy declaration applied" };
  } catch (err) {
    return { applied: false, detail: `Privacy apply failed: ${(err as Error).message}` };
  }
}

/**
 * Publishes privacy declaration changes via asc web privacy publish.
 */
export async function publishPrivacy(
  appId: string,
  confirm: boolean,
  executor: CommandExecutor = defaultExecutor
): Promise<PrivacyPublishResult> {
  if (!confirm) {
    return { published: false, detail: "Confirmation required to publish privacy declaration" };
  }

  try {
    const { stdout } = await executor(
      "asc",
      ["web", "privacy", "publish", "--app", appId, "--output", "json"],
      {}
    );
    return { published: true, detail: "Privacy declaration published" };
  } catch (err) {
    return { published: false, detail: `Privacy publish failed: ${(err as Error).message}` };
  }
}
