import { execFile } from "node:child_process";

export interface ResolvedExpoConfig {
  ios?: { bundleIdentifier?: string; appleTeamId?: string; [key: string]: unknown };
  android?: { package?: string; [key: string]: unknown };
  [key: string]: unknown;
}

export type ExpoConfigExecutor = (
  cwd: string
) => Promise<{ stdout: string; stderr: string }>;

/** Default executor: shells out to `npx expo config --type public --json`. */
export const defaultExpoConfigExecutor: ExpoConfigExecutor = (cwd) =>
  new Promise((resolve, reject) => {
    execFile(
      "npx",
      ["expo", "config", "--type", "public", "--json"],
      { cwd, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`expo config failed: ${stderr || error.message}`));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });

export interface ExpoConfigResult {
  /** Present when resolution succeeded. */
  config?: ResolvedExpoConfig;
  /** Present when the Expo CLI could not be run or produced no usable output. */
  error?: string;
}

/**
 * Resolves the effective Expo configuration via `npx expo config --type public --json`,
 * which is preferred over reading `app.json` directly because the project may define
 * its configuration in `app.config.js` or `app.config.ts` instead.
 *
 * The executor is injectable so unit tests can supply fixture output without shelling
 * out to a real `npx expo` process; production code uses `defaultExpoConfigExecutor`.
 */
export async function resolveExpoConfig(
  cwd: string,
  executor: ExpoConfigExecutor = defaultExpoConfigExecutor
): Promise<ExpoConfigResult> {
  try {
    const { stdout } = await executor(cwd);
    const parsed = JSON.parse(stdout) as ResolvedExpoConfig;
    return { config: parsed };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
