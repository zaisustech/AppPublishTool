import { runPlan, PlanReport, PlanOptions } from "../plan/index.js";
import { createBundleId, AscCommandExecutor } from "../integrations/asc/index.js";
import { readAppFacts } from "../state/appFacts.js";

export interface ApplyOptions extends PlanOptions {
  confirm?: boolean;
}

export interface ApplyResult {
  plan: PlanReport;
  executed: Array<{ platform: string; resource: string; created: boolean; detail: string }>;
}

/**
 * Re-evaluates the same CHECK model as `runPlan` and, when `confirm: true`,
 * executes CREATE decisions (bundle-ID creation only — app-record creation
 * remains BLOCK-only).
 *
 * Without `--confirm`, behaves identically to `zapp plan`.
 */
export async function runApply(options: ApplyOptions): Promise<ApplyResult> {
  const { confirm = false, root, ascExecutor, gpcExecutor } = options;
  const plan = await runPlan({ root, ascExecutor, gpcExecutor });
  const executed: ApplyResult["executed"] = [];

  if (!confirm) {
    return { plan, executed };
  }

  // Read facts to get project name for bundle-ID creation
  const facts = await readAppFacts(root);
  const projectName = facts?.project?.name ?? "Untitled";

  for (const platform of plan.platforms) {
    if (platform.platform !== "ios") continue;

    // Only execute bundle-ID CREATE decisions
    if (platform.bundleId?.action === "CREATE" && platform.identifier) {
      const result = await createBundleId(
        platform.identifier,
        projectName,
        ascExecutor
      );
      executed.push({
        platform: "ios",
        resource: "bundle-id",
        created: result.created,
        detail: result.detail ?? (result.created ? "Created" : "Failed"),
      });
    }
  }

  return { plan, executed };
}
