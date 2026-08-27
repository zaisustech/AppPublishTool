import path from "node:path";
import { promises as fs } from "node:fs";
import { discover } from "../../discovery/index.js";
import { scaffoldDraftManifest } from "../../screenshots/scaffold.js";
import { draftManifestPath, rawScreenshotsDir } from "../../screenshots/paths.js";

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * First-time project setup: runs discovery, creates the `.publisher/`
 * screenshot scaffold (raw dir + a starter draft manifest), and reports
 * blockers. Never overwrites an existing draft manifest — re-running `init`
 * is safe.
 */
export async function runInitCommand(cwd: string): Promise<number> {
  const { facts, factsPath } = await discover({ root: cwd });
  console.log(`Wrote ${factsPath}`);
  console.log(`Project: ${facts.project.name} (${facts.project.type})`);

  const rawDir = rawScreenshotsDir(cwd);
  await fs.mkdir(rawDir, { recursive: true });
  console.log(`Raw screenshots directory ready: ${rawDir}`);

  const draftPath = draftManifestPath(cwd);
  if (await pathExists(draftPath)) {
    console.log(`Draft manifest already exists, not overwriting: ${draftPath}`);
  } else {
    const manifest = scaffoldDraftManifest(facts);
    await fs.mkdir(path.dirname(draftPath), { recursive: true });
    await fs.writeFile(draftPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

    if (manifest.screens.length === 0) {
      console.log(
        `Scaffolded ${draftPath} with no placeholder screens (no evidenced capabilities detected yet) — add screens manually once you have real app screenshots.`
      );
    } else {
      console.log(`Scaffolded ${draftPath} with ${manifest.screens.length} placeholder screen(s) from detected capabilities.`);
      console.log(
        "Fill in each screen's `source` (place the matching real screenshot under .publisher/screenshots/raw/) and replace the placeholder headline/subheadline, then run `zapp screenshots capture` and `zapp screenshots plan`."
      );
    }
  }

  if (facts.blockers.length > 0) {
    console.log("\nBlockers from discovery:");
    for (const blocker of facts.blockers) {
      console.log(`  [${blocker.code}] ${blocker.message}`);
    }
    return 1;
  }

  return 0;
}
