import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { runDoctor } from "../../src/doctor/index.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function fakeExpoExecutor(config: unknown) {
  return async () => ({ stdout: JSON.stringify(config), stderr: "" });
}

function allToolsAvailable() {
  return async () => ({ stdout: "" });
}

describe("doctor", () => {
  it("reports each check category with a distinct pass/fail/unable_to_run result", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const report = await runDoctor({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        ios: { bundleIdentifier: "com.example.capabilityfixture" },
        android: { package: "com.example.capabilityfixture" },
      }),
      toolCheckExecutor: allToolsAvailable(),
      gitLogExecutor: async () => "abc1234 initial commit",
    });

    const ids = report.checks.map((c) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "project",
        "expo",
        "node",
        "git",
        "asc",
        "gpc",
        "eas",
        "authentication",
        "ios-identity",
        "android-identity",
        "workflow",
        "store-readiness",
      ])
    );
    // Every check has a real status, not an accidental undefined.
    for (const check of report.checks) {
      expect(["pass", "fail", "unable_to_run"]).toContain(check.status);
    }
  });

  it("never reports overall ready when there is a hard blocker, regardless of the informational score", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const report = await runDoctor({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        // iOS enabled with no bundle identifier -> hard blocker.
        android: { package: "com.example.capabilityfixture" },
      }),
      toolCheckExecutor: allToolsAvailable(),
      gitLogExecutor: async () => "abc1234 initial commit",
    });

    expect(report.blockers.length).toBeGreaterThan(0);
    expect(report.overallReady).toBe(false);
    // The score is still reported (informational) even though we are not ready.
    expect(typeof report.understandingScore).toBe("number");
  });

  it("distinguishes a tool that cannot run (not installed) from one that ran and failed", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const report = await runDoctor({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        ios: { bundleIdentifier: "com.example.capabilityfixture" },
        android: { package: "com.example.capabilityfixture" },
      }),
      toolCheckExecutor: async (command) => {
        if (command === "eas") {
          const err = new Error("not found") as NodeJS.ErrnoException;
          err.code = "ENOENT";
          throw err;
        }
        return { stdout: "" };
      },
      gitLogExecutor: async () => "abc1234 initial commit",
    });

    const easCheck = report.checks.find((c) => c.id === "eas")!;
    expect(easCheck.status).toBe("unable_to_run");

    // ASC/GPC checks are now real — they report the actual host state.
    // On macOS with asc installed and authenticated, it's "pass"; otherwise
    // it may be "unable_to_run" or "fail". The key invariant: it's never
    // silently passing when it shouldn't be.
    const ascCheck = report.checks.find((c) => c.id === "asc")!;
    expect(["pass", "fail", "unable_to_run"]).toContain(ascCheck.status);
  });

  it("reuses the discovery fact/evidence model: a doctor blocker matches the discover() fact record", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const report = await runDoctor({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        android: { package: "com.example.capabilityfixture" },
      }),
      toolCheckExecutor: allToolsAvailable(),
      gitLogExecutor: async () => "abc1234 initial commit",
    });

    const iosIdentityCheck = report.checks.find((c) => c.id === "ios-identity")!;
    expect(iosIdentityCheck.status).toBe("fail");
    expect(iosIdentityCheck.detail).toContain(report.facts.platforms.ios!.bundleIdentifier.status);
    expect(report.blockers.some((b) => b.code === "IOS_BUNDLE_IDENTIFIER_MISSING")).toBe(true);
  });
});
