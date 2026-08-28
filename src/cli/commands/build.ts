import { Platform } from "../../integrations/eas/build.js";
import { runBuild } from "../../build/index.js";
import { EasCommandExecutor } from "../../integrations/eas/auth.js";

export async function runBuildCommand(
  cwd: string,
  profile: string,
  platform: Platform,
  confirm: boolean,
  easExecutor?: EasCommandExecutor
): Promise<number> {
  try {
    const result = await runBuild({ root: cwd, profile, platform, confirm, easExecutor });

    console.log(confirm ? "Zapp build (confirmed)\n" : "Zapp build (dry-run)\n");

    console.log(`Platform: ${platform === "ios" ? "iOS" : "Android"}`);
    console.log(`Profile: ${result.profile}`);
    console.log(`EAS auth: ${result.authenticated ? "authenticated" : "not authenticated"}`);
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

    return confirm && result.buildId ? 0 : (result.authenticated ? 0 : 1);
  } catch (err) {
    console.error(`Build failed: ${(err as Error).message}`);
    return 1;
  }
}
