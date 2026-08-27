import { discover } from "../../discovery/index.js";

export async function runDiscoverCommand(cwd: string): Promise<number> {
  const { facts, factsPath } = await discover({ root: cwd });

  console.log(`Wrote ${factsPath}`);
  console.log(`Project: ${facts.project.name} (${facts.project.type})`);

  for (const [platform, entry] of [
    ["ios", facts.platforms.ios] as const,
    ["android", facts.platforms.android] as const,
  ]) {
    if (!entry) continue;
    const identifierFact =
      platform === "ios" ? facts.platforms.ios!.bundleIdentifier : facts.platforms.android!.packageName;
    console.log(
      `${platform}: enabled=${entry.enabled} identifier=${identifierFact.value ?? "(unknown)"} status=${identifierFact.status}`
    );
  }

  console.log(`Understanding score: ${facts.analysis.understandingScore}/100`);

  if (facts.blockers.length > 0) {
    console.log("\nBlockers:");
    for (const blocker of facts.blockers) {
      console.log(`  [${blocker.code}] ${blocker.message}`);
    }
    return 1;
  }

  return 0;
}
