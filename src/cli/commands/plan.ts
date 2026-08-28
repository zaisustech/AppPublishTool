import { runPlan, PlatformPlan } from "../../plan/index.js";
import { ProposedAction } from "../../discovery/storeResourceModel.js";

const ACTION_ICON: Record<ProposedAction, string> = {
  REUSE: "✓",
  CREATE: "+",
  UPDATE: "~",
  BLOCK: "✗",
};

export async function runPlanCommand(cwd: string): Promise<number> {
  try {
    const report = await runPlan({ root: cwd });

    console.log("Zapp plan (dry-run)\n");
    console.log(`Facts: ${report.factsPath}\n`);

    for (const platform of report.platforms) {
      const icon = ACTION_ICON[platform.action];
      const status = platform.enabled ? `${platform.identifier ?? "N/A"} (${platform.identifierStatus ?? "N/A"})` : "not enabled";
      console.log(`${icon} ${platform.platform.toUpperCase()}: ${platform.action}`);
      console.log(`  Identity: ${status}`);
      console.log(`  ${platform.detail}`);
      if (platform.bundleId) {
        const bundleIcon = ACTION_ICON[platform.bundleId.action];
        console.log(`  ${bundleIcon} Bundle ID: ${platform.bundleId.action} — ${platform.bundleId.detail}`);
      }
      if (platform.authRequired) {
        console.log(`  ⚠ Authentication required before a REUSE/CREATE decision can be determined`);
      }
      console.log();
    }

    // Summary
    const actions = report.platforms.map((p) => p.action);
    if (actions.every((a) => a === "BLOCK")) {
      console.log("Result: All platforms blocked — resolve issues above before publishing.");
      return 1;
    }
    if (actions.some((a) => a === "CREATE" || a === "UPDATE")) {
      console.log("Result: Some platforms require resource creation/update — review above.");
      return 0;
    }
    console.log("Result: All enabled platforms can reuse existing resources.");
    return 0;
  } catch (err) {
    console.error(`Plan failed: ${(err as Error).message}`);
    return 1;
  }
}
