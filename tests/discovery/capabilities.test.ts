import { describe, it, expect } from "vitest";
import path from "node:path";
import { detectCapabilities } from "../../src/discovery/capabilities/detect.js";
import { collectSourceFiles } from "../../src/discovery/capabilities/sourceScanner.js";
import { inspectPackageJson } from "../../src/discovery/inspectors/packageJson.js";
import { inspectNativeFolders } from "../../src/discovery/inspectors/nativeFolders.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

describe("capability detection", () => {
  it("distinguishes installed vs. imported vs. configured vs. used across the fixture's capabilities", async () => {
    const root = path.join(FIXTURES_ROOT, "capability-fixture");
    const packageJson = await inspectPackageJson(root);
    const nativeFolders = await inspectNativeFolders(root);
    const sourceFiles = await collectSourceFiles(root);

    const capabilities = detectCapabilities({
      dependencies: packageJson.dependencies,
      devDependencies: packageJson.devDependencies,
      sourceFiles,
      expoPlugins: ["expo-camera"],
      iosInfoPlistRaw: nativeFolders.ios.infoPlist?.raw,
      androidManifestRaw: nativeFolders.android.manifest?.raw,
    });

    const byId = Object.fromEntries(capabilities.map((c) => [c.id, c]));

    // revenuecat: installed + imported + used, but no permission/plugin config exists for it.
    expect(byId["revenuecat"]).toMatchObject({ installed: true, imported: true, used: true, configured: false });

    // camera: installed + imported + used + configured (plugin, Info.plist, and manifest all present).
    expect(byId["camera"]).toMatchObject({ installed: true, imported: true, used: true, configured: true });

    // location: installed only — not imported, not used, not configured, distinguishing
    // "installed" from every stronger evidence level.
    expect(byId["location"]).toMatchObject({ installed: true, imported: false, used: false, configured: false });

    // push-notifications: nothing present at all.
    expect(byId["push-notifications"]).toMatchObject({ installed: false, imported: false, used: false, configured: false });
  });

  it("records evidence entries that name the file/dependency responsible for each detection", async () => {
    const root = path.join(FIXTURES_ROOT, "capability-fixture");
    const packageJson = await inspectPackageJson(root);
    const sourceFiles = await collectSourceFiles(root);

    const capabilities = detectCapabilities({
      dependencies: packageJson.dependencies,
      devDependencies: packageJson.devDependencies,
      sourceFiles,
    });

    const revenuecat = capabilities.find((c) => c.id === "revenuecat")!;
    expect(revenuecat.evidence.some((e) => e.detail.includes("react-native-purchases"))).toBe(true);
    expect(revenuecat.evidence.some((e) => e.source === "source-code")).toBe(true);
  });
});
