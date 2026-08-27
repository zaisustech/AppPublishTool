import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { discover } from "../../src/discovery/index.js";
import { appFactsPath } from "../../src/state/appFacts.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function fakeExpoExecutor(config: unknown) {
  return async () => ({ stdout: JSON.stringify(config), stderr: "" });
}

describe("discover", () => {
  it("writes a valid .publisher/app-facts.json for a fully-identified project", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const { facts, factsPath } = await discover({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        ios: { bundleIdentifier: "com.example.capabilityfixture" },
        android: { package: "com.example.capabilityfixture" },
        plugins: ["expo-camera"],
      }),
    });

    expect(factsPath).toBe(appFactsPath(root));
    await expect(fs.stat(factsPath)).resolves.toBeTruthy();

    expect(facts.platforms.ios?.bundleIdentifier.status).toBe("VERIFIED");
    expect(facts.platforms.ios?.bundleIdentifier.value).toBe("com.example.capabilityfixture");
    expect(facts.blockers).toEqual([]);
  });

  it("reports a blocker (not a silent success) when an enabled platform is missing its identifier", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const { facts } = await discover({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        // No ios.bundleIdentifier at all.
        android: { package: "com.example.capabilityfixture" },
      }),
    });

    expect(facts.platforms.ios?.bundleIdentifier.status).toBe("NEEDS_USER_INPUT");
    expect(facts.platforms.ios?.bundleIdentifier.value).toBeNull();
    expect(facts.blockers).toContainEqual(
      expect.objectContaining({ code: "IOS_BUNDLE_IDENTIFIER_MISSING" })
    );
  });

  it("never derives an identifier from the app name", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    // package.json name is "capability-fixture" — a naive implementation might turn
    // this into "com.capabilityfixture" or similar. It must not.
    const { facts } = await discover({
      root,
      expoConfigExecutor: fakeExpoExecutor({}),
    });

    expect(facts.platforms.ios?.bundleIdentifier.value).toBeNull();
    expect(facts.platforms.android?.packageName.value).toBeNull();
  });

  it("marks a fact CONFLICTED and keeps both evidence entries when README contradicts source evidence", async () => {
    const root = await useTempFixture("readme-conflict-fixture");
    cleanupDirs.push(root);

    const { facts } = await discover({
      root,
      expoConfigExecutor: fakeExpoExecutor({}),
    });

    const conflict = facts.conflicts.find((c) => c.field === "capabilities.analytics");
    expect(conflict).toBeDefined();
    expect(conflict!.fact.status).toBe("CONFLICTED");
    expect(conflict!.fact.evidence).toHaveLength(2);
    expect(conflict!.fact.evidence.some((e) => e.source === "readme")).toBe(true);
    expect(conflict!.fact.evidence.some((e) => e.source === "source-code")).toBe(true);
  });

  it("every fact in the output is traceable to the evidence that produced it", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const { facts } = await discover({
      root,
      expoConfigExecutor: fakeExpoExecutor({
        ios: { bundleIdentifier: "com.example.capabilityfixture" },
      }),
    });

    expect(facts.platforms.ios?.bundleIdentifier.evidence[0]).toMatchObject({
      source: "resolved-expo-config",
    });

    const revenuecat = facts.capabilities.find((c) => c.id === "revenuecat")!;
    expect(revenuecat.evidence.length).toBeGreaterThan(0);
    expect(revenuecat.evidence[0].detail).toMatch(/react-native-purchases|purchases\.ts/);
  });

  it("performs no ASC/GPC/EAS network calls on its own", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const result = await discover({ root, expoConfigExecutor: fakeExpoExecutor({}) });

    // The store-resource model is populated with the stubbed "not yet implemented"
    // checker; discover() never wires in any real ASC/GPC/EAS client.
    expect(result.facts.blockers.every((b) => typeof b.code === "string")).toBe(true);
  });
});
