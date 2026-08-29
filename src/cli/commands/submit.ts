import { BuildMode } from "../../build/index.js";
import { Platform } from "../../integrations/eas/build.js";
import { runSubmit } from "../../submit/index.js";
import { EasCommandExecutor } from "../../integrations/eas/auth.js";

export async function runSubmitCommand(
  cwd: string,
  buildId: string | undefined,
  profile: string,
  platform: Platform,
  mode: BuildMode,
  confirm: boolean,
  easExecutor?: EasCommandExecutor
): Promise<number> {
  try {
    const result = await runSubmit({ root: cwd, buildId, profile, platform, mode, confirm, easExecutor });

    console.log(confirm ? "Zapp submit (confirmed)\n" : "Zapp submit (dry-run)\n");

    console.log(`Platform: ${platform === "ios" ? "iOS" : "Android"}`);
    console.log(`Mode: ${result.mode}`);
    console.log(`Profile: ${result.profile}`);
    console.log(`Provider: ${result.authProvider}`);
    if (result.track) {
      console.log(`Track: ${result.track}`);
    }
    if (result.artifactPath) {
      console.log(`Artifact: ${result.artifactPath}`);
    }
    console.log(`Build ID: ${result.buildId ?? "not specified"}`);
    if (result.statusCode) {
      console.log(`Status code: ${result.statusCode}`);
    }
    console.log(`${result.authProvider} auth: ${result.authenticated ? "authenticated" : "not authenticated"}`);
    if (result.authDetail) {
      console.log(`  ${result.authDetail}`);
    }
    console.log();

    if (result.authProvider === "EAS" && result.submissionId) {
      console.log(`Submission started: ${result.submissionId}`);
      console.log(`  The submission is running in the cloud. Use \`zapp status\` to check progress.`);
    } else if (result.authProvider === "GPC" && confirm && result.detail) {
      console.log(result.detail);
    } else if (confirm && !result.authenticated) {
      console.log(`BLOCKED: ${result.detail}`);
    } else if (confirm && !result.buildId) {
      console.log(`BLOCKED: ${result.detail}`);
    } else {
      console.log(result.detail);
      if (!confirm) {
        console.log(`\nRun with --confirm to actually start the submission.`);
      }
    }

    if (result.statusCode) {
      return 1;
    }
    if (result.authProvider === "GPC") {
      return result.authenticated && result.detail?.startsWith(confirm ? "Uploaded " : "Would upload") ? 0 : 1;
    }
    return confirm && result.submissionId ? 0 : (result.authenticated && result.buildId ? 0 : 1);
  } catch (err) {
    console.error(`Submit failed: ${(err as Error).message}`);
    return 1;
  }
}
