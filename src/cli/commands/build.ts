import { BuildMode, runBuild } from "../../build/index.js";
import { Platform } from "../../integrations/eas/build.js";
import { EasCommandExecutor } from "../../integrations/eas/auth.js";
import { AscCommandExecutor } from "../../integrations/asc/index.js";

export async function runBuildCommand(
  cwd: string,
  profile: string,
  platform: Platform,
  mode: BuildMode,
  uploadOnly: boolean,
  verbose: boolean,
  ipaPath: string | undefined,
  workspacePath: string | undefined,
  projectPath: string | undefined,
  scheme: string | undefined,
  teamId: string | undefined,
  confirm: boolean,
  easExecutor?: EasCommandExecutor,
  ascExecutor?: AscCommandExecutor
): Promise<number> {
  try {
    const result = await runBuild({
      root: cwd,
      profile,
      platform,
      mode,
      uploadOnly,
      verbose,
      ipaPath,
      workspacePath,
      projectPath,
      scheme,
      teamId,
      confirm,
      easExecutor,
      ascExecutor,
      onStage: confirm && mode === "app-store"
        ? (stage, line) => {
            console.log(`Stage: ${stage}`);
            if (verbose && line) {
              console.log(`  ${line}`);
            }
          }
        : undefined,
    });

    console.log(confirm ? "Zapp build (confirmed)\n" : "Zapp build (dry-run)\n");

    console.log(`Platform: ${platform === "ios" ? "iOS" : "Android"}`);
    console.log(`Mode: ${mode}`);
    if (uploadOnly) {
      console.log("Upload only: yes");
    }
    if (verbose) {
      console.log("Verbose: yes");
    }
    console.log(`Profile: ${result.profile}`);
    if (ipaPath) {
      console.log(`IPA: ${ipaPath}`);
    }
    if (workspacePath) {
      console.log(`Workspace: ${workspacePath}`);
    }
    if (projectPath) {
      console.log(`Project: ${projectPath}`);
    }
    if (scheme) {
      console.log(`Scheme: ${scheme}`);
    }
    if (teamId) {
      console.log(`Team ID: ${teamId}`);
    }
    if (result.statusCode) {
      console.log(`Status code: ${result.statusCode}`);
    }
    console.log(`${result.authProvider} auth: ${result.authenticated ? "authenticated" : "not authenticated"}`);
    if (result.authDetail) {
      console.log(`  ${result.authDetail}`);
    }
    console.log();

    if (result.buildId) {
      console.log(`Build started: ${result.buildId}`);
      console.log(`  The build is running in the cloud. Use \`zapp status\` to check progress.`);
    } else if (confirm && !result.authenticated) {
      console.log(`BLOCKED: ${result.detail}`);
    } else {
      console.log(result.detail);
      if (!confirm) {
        console.log(`\nRun with --confirm to actually start the build.`);
      }
    }

    if (!confirm) return 0;
    if (mode === "app-store") {
      return !!result.statusCode
        || result.detail?.startsWith("Failed") || result.detail?.startsWith("Build mode") || result.detail?.startsWith("App Store mode requires")
        || result.detail?.startsWith("ASC authentication required") || result.detail?.startsWith("Could not resolve")
        || result.detail?.startsWith("No ")
        ? 1
        : 0;
    }
    return result.buildId ? 0 : (result.authenticated ? 0 : 1);
  } catch (err) {
    console.error(`Build failed: ${(err as Error).message}`);
    return 1;
  }
}
