import { execFile } from "node:child_process";

export type GitLogExecutor = (cwd: string) => Promise<string>;

export const defaultGitLogExecutor: GitLogExecutor = (cwd) =>
  new Promise((resolve, reject) => {
    execFile(
      "git",
      ["log", "--oneline", "-n", "50"],
      { cwd, maxBuffer: 5 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr || error.message));
          return;
        }
        resolve(stdout);
      }
    );
  });

export interface GitHistoryInfo {
  present: boolean;
  commits: string[];
  error?: string;
}

/**
 * Reads recent Git history when the project is a Git repository. A project with
 * no Git history (or Git unavailable) is a normal, expected outcome, not an error.
 */
export async function inspectGitHistory(
  cwd: string,
  executor: GitLogExecutor = defaultGitLogExecutor
): Promise<GitHistoryInfo> {
  try {
    const stdout = await executor(cwd);
    const commits = stdout.split("\n").map((l) => l.trim()).filter(Boolean);
    return { present: true, commits };
  } catch (err) {
    return { present: false, commits: [], error: err instanceof Error ? err.message : String(err) };
  }
}
