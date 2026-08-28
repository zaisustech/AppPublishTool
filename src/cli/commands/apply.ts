import { runApply } from "../../apply/index.js";
import { ProposedAction } from "../../discovery/storeResourceModel.js";

const ACTION_ICON: Record<ProposedAction, string> = {
  REUSE: "✓",
  CREATE: "+",
  UPDATE: "~",
  BLOCK: "✗",
};

export async function runApplyCommand(cwd: string, confirm: boolean): Promise<number> {
  try {
    const result = await runApply({ root: cwd, confirm });

    console.log(confirm ? "Zapp apply (confirmed)\n" : "Zapp apply (dry-run)\n");
    console.log(`Facts: ${result.plan.factsPath}\n`);

    for (const platform of result.plan.platforms) {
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

    // Show executed actions — label success and failure distinctly so a failed
    // creation attempt (API error, or a race-guard refusal) is never printed
    // as if it succeeded.
    if (result.executed.length > 0) {
      console.log("Executed:");
      for (const action of result.executed) {
        const label = action.created ? "[created]" : "[failed]";
        console.log(`  ${label} ${action.platform} ${action.resource}: ${action.detail}`);
      }
      console.log();
    }

    // Summary
    if (!confirm) {
      const actions = result.plan.platforms.map((p) => p.action);
      if (actions.every((a) => a === "BLOCK")) {
        console.log("Result: All platforms blocked — resolve issues above before publishing.");
        return 1;
      }
      const hasCreate = result.plan.platforms.some(
        (p) => p.bundleId?.action === "CREATE" || p.action === "CREATE"
      );
      if (hasCreate) {
        console.log("Result: Resources would be created. Run with --confirm to execute.");
      } else {
        console.log("Result: All enabled platforms can reuse existing resources.");
      }
      return 0;
    }

    if (result.executed.length > 0) {
      const succeeded = result.executed.filter((a) => a.created).length;
      const failed = result.executed.length - succeeded;
      console.log(
        `Result: ${succeeded} resource(s) created${failed > 0 ? `, ${failed} failed` : ""}.`
      );
      return failed > 0 ? 1 : 0;
    }

    const actions = result.plan.platforms.map((p) => p.action);
    if (actions.every((a) => a === "BLOCK")) {
      console.log("Result: All platforms blocked — resolve issues above before publishing.");
      return 1;
    }
    console.log("Result: All enabled platforms can reuse existing resources.");
    return 0;
  } catch (err) {
    console.error(`Apply failed: ${(err as Error).message}`);
    return 1;
  }
}
