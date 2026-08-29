import { execFile } from "node:child_process";

type CommandExecutor = (
  command: string,
  args: string[],
  opts: { cwd?: string }
) => Promise<{ stdout: string }>;

const defaultExecutor: CommandExecutor = (command, args, opts) =>
  new Promise((resolve, reject) => {
    execFile(command, args, { cwd: opts.cwd, maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        Object.assign(error, { stdout, stderr });
        reject(error);
        return;
      }
      resolve({ stdout });
    });
  });

interface ToolStatus {
  name: string;
  installed: boolean;
  version?: string;
  reason?: string;
}

async function checkTool(
  name: string,
  checkCmd: string[],
  executor: CommandExecutor
): Promise<ToolStatus> {
  try {
    const { stdout } = await executor(checkCmd[0], checkCmd.slice(1), {});
    const version = stdout.trim().split("\n")[0];
    return { name, installed: true, version };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return { name, installed: false, reason: "not found on PATH" };
    }
    // Binary exists but errored — still installed
    return { name, installed: true, version: "unknown" };
  }
}

async function installAsc(executor: CommandExecutor): Promise<{ success: boolean; detail: string }> {
  try {
    await executor("brew", ["install", "asc"], {});
    return { success: true, detail: "asc installed via Homebrew" };
  } catch (err) {
    return { success: false, detail: `Failed to install asc: ${(err as Error).message}` };
  }
}

async function installGpc(executor: CommandExecutor): Promise<{ success: boolean; detail: string }> {
  try {
    await executor("npm", ["install", "-g", "@gpc-cli/cli"], {});
    return { success: true, detail: "gpc installed via npm" };
  } catch (err) {
    return { success: false, detail: `Failed to install gpc: ${(err as Error).message}` };
  }
}

export async function runInstallCommand(
  cwd: string,
  only?: "asc" | "gpc",
  executor: CommandExecutor = defaultExecutor
): Promise<number> {
  console.log("Checking tool availability...\n");

  const asc = await checkTool("asc", ["asc", "--version"], executor);
  const gpc = await checkTool("gpc", ["gpc", "--version"], executor);

  const tools = [asc, gpc];
  for (const t of tools) {
    const status = t.installed ? `✓ ${t.version}` : "✗ not installed";
    console.log(`  ${t.name}: ${status}`);
  }

  const needAsc = (only === undefined || only === "asc") && !asc.installed;
  const needGpc = (only === undefined || only === "gpc") && !gpc.installed;

  if (!needAsc && !needGpc) {
    console.log("\nAll tools already installed.");
    return 0;
  }

  console.log("\nInstalling missing tools...\n");

  let exitCode = 0;

  if (needAsc) {
    console.log("  Installing asc (Homebrew)...");
    const result = await installAsc(executor);
    if (result.success) {
      console.log(`  ✓ ${result.detail}`);
    } else {
      console.error(`  ✗ ${result.detail}`);
      exitCode = 1;
    }
  }

  if (needGpc) {
    console.log("  Installing gpc (npm)...");
    const result = await installGpc(executor);
    if (result.success) {
      console.log(`  ✓ ${result.detail}`);
    } else {
      console.error(`  ✗ ${result.detail}`);
      exitCode = 1;
    }
  }

  if (exitCode === 0) {
    console.log("\nInstallation complete.");
  } else {
    console.log("\nInstallation completed with errors.");
  }

  return exitCode;
}
