import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { runApplyCommand } from "../../src/cli/commands/apply.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempFixtureWithNoPlatformsEnabled(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-apply-cmd-"));
  const publisherDir = path.join(root, ".publisher");
  await fs.mkdir(publisherDir, { recursive: true });
  // Neither iOS nor Android enabled — runPlan resolves both platforms to
  // BLOCK ("platform not enabled") without ever calling ASC/GPC, so this
  // fixture is safe to run for real (no executor mocking needed).
  await fs.writeFile(
    path.join(publisherDir, "app-facts.json"),
    JSON.stringify({
      schemaVersion: 1,
      project: { type: "expo", name: "Test App" },
      platforms: {},
      capabilities: [],
      privacy: {},
      analysis: { understandingScore: 50 },
      blockers: [],
      conflicts: [],
      storeResources: [],
    }, null, 2)
  );
  return root;
}

describe("zapp apply CLI command", () => {
  it("dry-run (no --confirm) exits 1 when every platform is BLOCKed, matching the confirmed path and `zapp plan`", async () => {
    const root = await tempFixtureWithNoPlatformsEnabled();
    cleanupDirs.push(root);

    const exitCode = await runApplyCommand(root, false);
    expect(exitCode).toBe(1);
  });
});
