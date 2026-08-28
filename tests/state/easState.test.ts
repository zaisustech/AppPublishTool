import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { readEasState, writeEasState } from "../../src/state/easState.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("EAS state persistence", () => {
  it("returns empty default when file does not exist", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const state = await readEasState(root);
    expect(state).toEqual({});
  });

  it("write-then-read round-trips correctly", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const state = {
      ios: {
        lastBuildId: "build-123",
        lastSubmissionId: "sub-456",
      },
    };
    await writeEasState(root, state);
    const read = await readEasState(root);
    expect(read).toEqual(state);
  });

  it("creates .publisher/ directory if it does not exist", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    // Remove .publisher if it exists from the fixture
    await fs.rm(path.join(root, ".publisher"), { recursive: true, force: true });
    await writeEasState(root, { ios: { lastBuildId: "build-123" } });
    const stat = await fs.stat(path.join(root, ".publisher"));
    expect(stat.isDirectory()).toBe(true);
  });

  it("overwrites existing state", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, { ios: { lastBuildId: "build-123" } });
    await writeEasState(root, { ios: { lastBuildId: "build-456" } });
    const state = await readEasState(root);
    expect(state.ios?.lastBuildId).toBe("build-456");
  });

  it("write-then-read round-trips android section correctly", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const state = {
      android: {
        lastBuildId: "android-build-123",
        lastSubmissionId: "android-sub-456",
      },
    };
    await writeEasState(root, state);
    const read = await readEasState(root);
    expect(read).toEqual(state);
  });

  it("persists both ios and android sections independently", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, {
      ios: { lastBuildId: "ios-build" },
      android: { lastBuildId: "android-build" },
    });
    const read = await readEasState(root);
    expect(read.ios?.lastBuildId).toBe("ios-build");
    expect(read.android?.lastBuildId).toBe("android-build");
  });

  it("can update android without affecting ios", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await writeEasState(root, {
      ios: { lastBuildId: "ios-build", lastSubmissionId: "ios-sub" },
    });
    await writeEasState(root, {
      ios: { lastBuildId: "ios-build", lastSubmissionId: "ios-sub" },
      android: { lastBuildId: "android-build" },
    });
    const read = await readEasState(root);
    expect(read.ios?.lastBuildId).toBe("ios-build");
    expect(read.ios?.lastSubmissionId).toBe("ios-sub");
    expect(read.android?.lastBuildId).toBe("android-build");
    expect(read.android?.lastSubmissionId).toBeUndefined();
  });
});
