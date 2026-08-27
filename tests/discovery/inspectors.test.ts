import { describe, it, expect } from "vitest";
import path from "node:path";
import os from "node:os";
import { promises as fs } from "node:fs";
import { inspectPackageJson } from "../../src/discovery/inspectors/packageJson.js";
import { inspectAppConfig } from "../../src/discovery/inspectors/appConfig.js";
import { inspectEasJson } from "../../src/discovery/inspectors/easJson.js";
import { inspectNativeFolders } from "../../src/discovery/inspectors/nativeFolders.js";
import { inspectDocs } from "../../src/discovery/inspectors/docs.js";
import { inspectGitHistory } from "../../src/discovery/inspectors/gitHistory.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

describe("inspectors on an empty directory (no source files present)", () => {
  it("never throw and report absence instead", async () => {
    const empty = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-empty-"));

    await expect(inspectPackageJson(empty)).resolves.toMatchObject({ present: false });
    await expect(inspectAppConfig(empty)).resolves.toMatchObject({
      appJson: { present: false },
      appConfigPath: null,
      usesDynamicConfig: false,
    });
    await expect(inspectEasJson(empty)).resolves.toMatchObject({ present: false });
    await expect(inspectNativeFolders(empty)).resolves.toMatchObject({
      ios: { present: false },
      android: { present: false },
    });
    await expect(inspectDocs(empty)).resolves.toMatchObject({
      readme: { present: false },
      prdCandidates: [],
    });

    const gitResult = await inspectGitHistory(empty, async () => {
      throw new Error("not a git repository");
    });
    expect(gitResult.present).toBe(false);
    expect(gitResult.commits).toEqual([]);
  });
});

describe("inspectors on the capability fixture", () => {
  const root = path.join(FIXTURES_ROOT, "capability-fixture");

  it("read package.json dependencies", async () => {
    const info = await inspectPackageJson(root);
    expect(info.present).toBe(true);
    expect(info.dependencies["react-native-purchases"]).toBeDefined();
  });

  it("detect the ios/android native folders and their config files", async () => {
    const info = await inspectNativeFolders(root);
    expect(info.ios.present).toBe(true);
    expect(info.ios.infoPlist?.raw).toContain("NSCameraUsageDescription");
    expect(info.android.present).toBe(true);
    expect(info.android.manifest?.raw).toContain("android.permission.CAMERA");
  });
});
