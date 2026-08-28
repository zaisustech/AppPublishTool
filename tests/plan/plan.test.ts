import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runPlan } from "../../src/plan/index.js";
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

describe("zapp plan", () => {
  // The GPC live auth check needs a service-account key path — supply one via
  // env var so these tests don't depend on (or pollute) the real
  // ~/.zapp/credentials.json store.
  const originalGpcKeyPath = process.env.GPC_SERVICE_ACCOUNT_KEY_PATH;
  beforeEach(() => {
    process.env.GPC_SERVICE_ACCOUNT_KEY_PATH = "/fake/service-account.json";
  });
  afterEach(() => {
    if (originalGpcKeyPath === undefined) {
      delete process.env.GPC_SERVICE_ACCOUNT_KEY_PATH;
    } else {
      process.env.GPC_SERVICE_ACCOUNT_KEY_PATH = originalGpcKeyPath;
    }
  });

  it("reports REUSE when ASC app exists with verified bundle ID", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascApps = [{ bundleId: "com.example.test", name: "Test App" }];
    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "app-1", type: "apps", attributes: ascApps[0] }] }),
      })  // apps list
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test", name: "Test" } }] }),
      });  // bundle-ids list
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.action).toBe("REUSE");
    expect(ios.detail).toContain("Existing ASC app found");
    expect(ios.bundleId?.action).toBe("REUSE");
  });

  it("reports BLOCK when ASC app does not exist (manual App Store Connect step)", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found)
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test", name: "Test" } }] }),
      });  // bundle-ids list
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.action).toBe("BLOCK");
    expect(ios.detail).toContain("manual App Store Connect step");
    expect(ios.detail).not.toContain("CREATE");
    expect(ios.bundleId?.action).toBe("REUSE");
  });

  it("reports bundleId.action CREATE when bundle ID not registered", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "app-1", type: "apps", attributes: { bundleId: "com.example.test", name: "Test App" } }] }),
      })  // apps list (app exists)
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) });  // bundle-ids list (not found)
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.bundleId?.action).toBe("CREATE");
    expect(ios.bundleId?.detail).toContain("not yet registered");
  });

  it("reports bundleId REUSE and app-record BLOCK when bundle ID exists but app does not", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockResolvedValueOnce({ stdout: ascAuthOk })   // auth check
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })  // apps list (not found)
      .mockResolvedValueOnce({
        stdout: JSON.stringify({ data: [{ id: "bid-1", type: "bundleIds", attributes: { identifier: "com.example.test", name: "Test" } }] }),
      });  // bundle-ids list (found)
    const gpcExecutor = vi.fn().mockRejectedValue(new Error("not found"));

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.action).toBe("BLOCK");
    expect(ios.bundleId?.action).toBe("REUSE");
  });

  it("reports BLOCK for Android when app not found (never CREATE)", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    // ASC: auth check passes (mock), app lookup returns empty
    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })
      .mockResolvedValueOnce({ stdout: ascAuthOk })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) });
    // GPC: first call is --version (succeeds), second is auth check (succeeds),
    // third is apps details (not found)
    const gpcExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version
      .mockResolvedValueOnce({ stdout: "" })   // auth check
      .mockRejectedValueOnce(new Error("NOT_FOUND: app does not exist"));  // apps details

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const android = report.platforms.find((p) => p.platform === "android")!;
    expect(android.action).toBe("BLOCK");
    expect(android.detail).toContain("manual Play Console step");
    expect(android.detail).not.toContain("CREATE");
  });

  it("reports BLOCK when identity is missing/unverified", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(
      root,
      fakeFacts({
        platforms: {
          ios: {
            enabled: true,
            bundleIdentifier: {
              value: null,
              status: "UNKNOWN",
              evidence: [],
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
      })
    );

    const ascExecutor = vi.fn();
    const gpcExecutor = vi.fn();

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.action).toBe("BLOCK");
    expect(ios.detail).toContain("missing");
    expect(ascExecutor).not.toHaveBeenCalled();
  });

  it("reports BLOCK when ASC/GPC authentication is missing", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    // ASC tool available but not authenticated
    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version (tool available)
      .mockRejectedValueOnce(new Error("no active account"));  // auth check fails
    const gpcExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })   // --version
      .mockRejectedValueOnce(new Error("no service account"));  // auth check fails

    const report = await runPlan({ root, ascExecutor, gpcExecutor });
    const ios = report.platforms.find((p) => p.platform === "ios")!;
    expect(ios.action).toBe("BLOCK");
    expect(ios.authRequired).toBe(true);
    expect(ios.detail).toContain("authentication required");
  });

  it("makes zero mutating calls on adapters", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeFacts(root, fakeFacts());

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })
      .mockResolvedValueOnce({ stdout: ascAuthOk })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) })
      .mockResolvedValueOnce({ stdout: JSON.stringify({ data: [] }) });
    const gpcExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({ title: "Test App" }),
    });

    await runPlan({ root, ascExecutor, gpcExecutor });

    // Verify only read-only commands were called — check the actual args
    // passed to each executor, not just the binary name (which can never
    // contain "create"/"update"/"delete" regardless of what args were sent).
    const mutatingWords = ["create", "update", "delete", "remove"];
    for (const call of ascExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ").toLowerCase();
      for (const word of mutatingWords) {
        expect(args).not.toContain(word);
      }
    }
    for (const call of gpcExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ").toLowerCase();
      for (const word of mutatingWords) {
        expect(args).not.toContain(word);
      }
    }
  });
});
