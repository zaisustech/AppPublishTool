import { execFile } from "node:child_process";

export type ToolCheckExecutor = (
  command: string,
  args: string[],
  cwd: string
) => Promise<{ stdout: string }>;

export const defaultToolCheckExecutor: ToolCheckExecutor = (command, args, cwd) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

/**
 * Checks whether a CLI tool is available at all, distinguishing "not installed"
 * (ENOENT) from "installed but errored for another reason" — doctor must report
 * these as different outcomes rather than collapsing them into one failure.
 */
export async function isToolAvailable(
  command: string,
  args: string[],
  cwd: string,
  executor: ToolCheckExecutor = defaultToolCheckExecutor
): Promise<boolean> {
  try {
    await executor(command, args, cwd);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    return code !== "ENOENT";
  }
}
