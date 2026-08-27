import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { discover } from "../../src/discovery/index.js";
import { runDoctor } from "../../src/doctor/index.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

// These tests use the REAL Expo CLI (via `npx expo config`), the real `git`
// binary, and real filesystem I/O — no injected executors — against a
// self-contained fixture project, to exercise the full discover -> doctor
// pipeline the way a real invocation would. Network access to npm (to
// resolve the `expo` package via npx) is required for these to pass.
describe("discover + doctor end-to-end (real Expo CLI, no mocks)", () => {
  it(
    "produces a facts file and doctor report that reflect the project's actual configuration",
    async () => {
      const root = await useTempFixture("e2e-fixture");
      cleanupDirs.push(root);

      const { facts, factsPath } = await discover({ root });

      expect(facts.platforms.ios?.bundleIdentifier.value).toBe("com.example.e2efixture");
      expect(facts.platforms.ios?.bundleIdentifier.status).toBe("VERIFIED");
      expect(facts.platforms.android?.packageName.value).toBe("com.example.e2efixture");
      expect(facts.blockers).toEqual([]);
      await expect(fs.stat(factsPath)).resolves.toBeTruthy();

      const capability = facts.capabilities.find((c) => c.id === "camera")!;
      expect(capability.installed).toBe(true);
      expect(capability.imported).toBe(true);
      expect(capability.used).toBe(true);

      const report = await runDoctor({ root });
      expect(report.overallReady).toBe(true);
      expect(report.checks.find((c) => c.id === "ios-identity")?.status).toBe("pass");
      expect(report.checks.find((c) => c.id === "android-identity")?.status).toBe("pass");

      // No App Store Connect / Google Play / EAS network call is ever made by this
      // pipeline in this change — both are honestly reported as not-yet-implemented
      // rather than silently succeeding or silently making a real remote call.
      expect(report.checks.find((c) => c.id === "asc")?.status).toBe("unable_to_run");
      expect(report.checks.find((c) => c.id === "gpc")?.status).toBe("unable_to_run");
    },
    60_000
  );
});
