import { Platform } from "../../integrations/eas/build.js";
import { runStatus } from "../../status/index.js";
import { EasCommandExecutor } from "../../integrations/eas/auth.js";

export async function runStatusCommand(
  cwd: string,
  buildId: string | undefined,
  submissionId: string | undefined,
  platform: Platform,
  easExecutor?: EasCommandExecutor
): Promise<number> {
  try {
    const result = await runStatus({ root: cwd, buildId, submissionId, platform, easExecutor });

    console.log("Zapp status\n");
    console.log(`Platform: ${platform === "ios" ? "iOS" : "Android"}`);

    // Build status
    if (result.build) {
      if (result.build.found) {
        console.log(`Build: ${result.build.buildId}`);
        console.log(`  Status: ${result.build.status ?? "unknown"}`);
      } else {
        console.log(`Build: ${result.build.detail}`);
      }
    }

    // Submission status
    if (result.submission) {
      if (result.submission.found) {
        console.log(`Submission: ${result.submission.submissionId}`);
        console.log(`  Status: ${result.submission.status ?? "unknown"}`);
      } else {
        console.log(`Submission: ${result.submission.detail}`);
      }
    }

    console.log();
    console.log("(This command is read-only — it never starts a build or submission.)");

    return 0;
  } catch (err) {
    console.error(`Status check failed: ${(err as Error).message}`);
    return 1;
  }
}
