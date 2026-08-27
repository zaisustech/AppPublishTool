import path from "node:path";
import { promises as fs } from "node:fs";
import { discover } from "../../discovery/index.js";
import { scaffoldManifest } from "../../screenshots/scaffold.js";
import { manifestPath } from "../../screenshots/paths.js";
import { readConfig, resolveScreenshotsRawDir } from "../../state/config.js";

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * First-time project setup: runs discovery, creates the raw screenshots
 * directory, and scaffolds the single screenshot manifest, then reports
 * blockers. Never overwrites an existing manifest — re-running `init` is
 * safe.
 */
export async function runInitCommand(cwd: string): Promise<number> {
  const { facts, factsPath } = await discover({ root: cwd });
  console.log(`Wrote ${factsPath}`);
  console.log(`Project: ${facts.project.name} (${facts.project.type})`);

  const rawDir = resolveScreenshotsRawDir(cwd, await readConfig(cwd));
  await fs.mkdir(rawDir, { recursive: true });
  console.log(`Raw screenshots directory ready: ${rawDir}`);

  const manifestFile = manifestPath(cwd);
  if (await pathExists(manifestFile)) {
    console.log(`Manifest already exists, not overwriting: ${manifestFile}`);
  } else {
    const manifest = scaffoldManifest(facts);
    await fs.mkdir(path.dirname(manifestFile), { recursive: true });
    await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2) + "\n", "utf8");

    if (manifest.screens.length === 0) {
      console.log(
        `Scaffolded ${manifestFile} with no placeholder screens (no evidenced capabilities detected yet) — add screens manually once you have real app screenshots.`
      );
    } else {
      console.log(`Scaffolded ${manifestFile} with ${manifest.screens.length} placeholder screen(s) from detected capabilities.`);
      console.log(
        `Fill in each screen's \`source\` (place the matching real screenshot under ${rawDir}) and replace the placeholder headline/subheadline, then run \`zapp screenshots capture\` and \`zapp screenshots plan\`.`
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
