import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runApply } from "../../src/apply/index.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function fakeFacts(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    project: { type: "expo", name: "Test App" },
    platforms: {
      ios: {
        enabled: true,
        bundleIdentifier: {
          value: "com.example.test",
          status: "VERIFIED",
          evidence: [{ source: "resolved-expo-config", detail: "test" }],
        },
      },
      android: {
        enabled: true,
        packageName: {
          value: "com.example.test",
          status: "VERIFIED",
          evidence: [{ source: "resolved-expo-config", detail: "test" }],
        },
      },
    },
    capabilities: [],
    privacy: {},
    analysis: { understandingScore: 50 },
    blockers: [],
    conflicts: [],
    storeResources: [],
    ...overrides,
  };
}

async function writeFacts(root: string, facts: unknown) {
  const dir = path.join(root, ".publisher");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "app-facts.json"), JSON.stringify(facts, null, 2));
}

const ascAuthOk = JSON.stringify({
  credentials: [{ name: "default", isDefault: true, validation: "works" }],
});

function createAscExecutor(bundleIdFound: boolean) {
  return vi.fn()
    .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
    .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
    .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found)
    .mockResolvedValueOnce({
      stdout: bundleIdFound
        ? JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test", name: "Test" } }] })
        : JSON.stringify({ data: [] })
    });  // bundle-ids list
}

describe("zapp apply", () => {
  it("with confirm: false performs zero adapter calls beyond runPlan", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = createAscExecutor(false);
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const result = await runApply({ root, confirm: false, ascExecutor, gpcExecutor });
    expect(result.executed).toHaveLength(0);
    // Only runPlan's calls should have happened (4 for ASC: version, auth, apps, bundle-ids)
    expect(ascExecutor).toHaveBeenCalledTimes(4);
  });

  it("with confirm: true calls createBundleId when bundleId.action is CREATE", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    // createBundleId re-checks existence internally (defense in depth) before
    // creating, so a real CREATE run calls `asc bundle-ids list` twice: once
    // from runPlan's decision, once from createBundleId's own guard.
    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found)
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // bundle-ids list (via runPlan, not found -> CREATE)
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // bundle-ids list (via createBundleId's own guard, still not found)
      .mockResolvedValueOnce({ stdout: "" });   // bundle-ids create
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const result = await runApply({ root, confirm: true, ascExecutor, gpcExecutor });
    expect(result.executed).toHaveLength(1);
    expect(result.executed[0].resource).toBe("bundle-id");
    expect(result.executed[0].created).toBe(true);
    expect(result.executed[0].detail).toContain("registered");
    expect(ascExecutor).toHaveBeenCalledTimes(6);
  });

  it("with confirm: true reports created: false when the create call fails", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found)
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // bundle-ids list (via runPlan, not found -> CREATE)
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // bundle-ids list (via createBundleId's own guard, still not found)
      .mockRejectedValueOnce(new Error("permission denied"));  // bundle-ids create fails
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const result = await runApply({ root, confirm: true, ascExecutor, gpcExecutor });
    expect(result.executed).toHaveLength(1);
    expect(result.executed[0].created).toBe(false);
    expect(result.executed[0].detail).toContain("Failed to create bundle ID");
  });

  it("with confirm: true and BLOCK app-record never calls ASC creation for app", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found -> BLOCK)
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test", name: "Test" } }] }),
      });  // bundle-ids list (found -> REUSE)
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const result = await runApply({ root, confirm: true, ascExecutor, gpcExecutor });
    expect(result.executed).toHaveLength(0);
    // Verify no "apps create" or "iris" calls were made
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ");
      expect(args).not.toContain("apps create");
      expect(args).not.toContain("iris");
    }
  });

  it("with confirm: true and only REUSE/BLOCK decisions performs zero mutating calls", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "app-1", type: "apps", attributes: { bundleId: "com.example.test" } }] }),
      })  // apps list (found -> REUSE)
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test" } }] }),
      });  // bundle-ids list (found -> REUSE)
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const result = await runApply({ root, confirm: true, ascExecutor, gpcExecutor });
    expect(result.executed).toHaveLength(0);
    // Verify no "create" commands were called
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ");
      expect(args).not.toContain("create");
    }
  });
});
