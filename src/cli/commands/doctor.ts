import { runDoctor, CheckStatus } from "../../doctor/index.js";

const STATUS_ICON: Record<CheckStatus, string> = {
  pass: "✓",
  fail: "✗",
  unable_to_run: "?",
};

export async function runDoctorCommand(cwd: string): Promise<number> {
  const report = await runDoctor({ root: cwd });

  console.log("Zapp doctor\n");
  for (const check of report.checks) {
    const icon = STATUS_ICON[check.status];
    console.log(`${icon} ${check.label}${check.detail ? ` — ${check.detail}` : ""}`);
  }

  console.log(`\nUnderstanding score (informational): ${report.understandingScore}/100`);

  if (report.blockers.length > 0) {
    console.log("\nHard blockers (these are never overridden by the score above):");
    for (const blocker of report.blockers) {
      console.log(`  [${blocker.code}] ${blocker.message}`);
    }
  }

  console.log(`\nOverall: ${report.overallReady ? "ready" : "not ready"}`);

  return report.overallReady ? 0 : 1;
}
