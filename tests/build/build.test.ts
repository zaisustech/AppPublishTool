import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { runBuild } from "../../src/build/index.js";
import { useTempFixture } from "../helpers/tempFixture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function createEasExecutor(authenticated: boolean) {
  const executor = vi.fn().mockResolvedValueOnce({ stdout: "" }); // eas --version
  if (authenticated) {
    executor.mockResolvedValue({ stdout: "user@example.com" }); // eas whoami
  } else {
    executor.mockRejectedValue(new Error("not logged in")); // eas whoami
  }
  return executor;
}

describe("zapp build", () => {
  it("dry-run reports profile and auth status without calling startBuild", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(true);

    const result = await runBuild({ root, profile: "production", confirm: false, easExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.profile).toBe("production");
    expect(result.mode).toBe("eas");
    expect(result.authenticated).toBe(true);
    expect(result.authProvider).toBe("EAS");
    expect(result.buildId).toBeUndefined();
    // Only checkEasAuth calls should have happened (2: version + whoami)
    expect(easExecutor).toHaveBeenCalledTimes(2);
  });

  it("--confirm blocks when not authenticated", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(false);

    const result = await runBuild({ root, profile: "production", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.mode).toBe("eas");
    expect(result.authenticated).toBe(false);
    expect(result.authProvider).toBe("EAS");
    expect(result.buildId).toBeUndefined();
    expect(result.detail).toContain("required");
  });

  it("--confirm starts build and persists build ID when authenticated", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-789", status: "in-queue" }) });  // eas build

    const result = await runBuild({ root, profile: "development", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.buildId).toBe("build-789");
    expect(result.authenticated).toBe(true);
    expect(result.mode).toBe("eas");
    expect(result.authProvider).toBe("EAS");

    // Verify eas-state.json was written
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.ios?.lastBuildId).toBe("build-789");
  });

  it("--confirm starts android build and persists build ID in android section", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-android-1", status: "in-queue" }) });  // eas build

    const result = await runBuild({ root, profile: "production", platform: "android", confirm: true, easExecutor });
    expect(result.dryRun).toBe(false);
    expect(result.buildId).toBe("build-android-1");
    expect(result.authenticated).toBe(true);
    expect(result.mode).toBe("eas");
    expect(result.authProvider).toBe("EAS");

    // Verify eas-state.json was written to android section
    const statePath = path.join(root, ".publisher", "eas-state.json");
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    expect(state.android?.lastBuildId).toBe("build-android-1");
    expect(state.ios?.lastBuildId).toBeUndefined();
  });

  it("dry-run mentions android when platform is android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = createEasExecutor(true);

    const result = await runBuild({ root, profile: "production", platform: "android", confirm: false, easExecutor });
    expect(result.dryRun).toBe(true);
    expect(result.mode).toBe("eas");
    expect(result.detail).toContain("Android");
    expect(result.detail).not.toContain("iOS");
  });

  it("--confirm returns immediately without waiting", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const easExecutor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com" })  // eas whoami
      .mockResolvedValueOnce({ stdout: JSON.stringify({ id: "build-789" }) });  // eas build

    const result = await runBuild({ root, profile: "production", confirm: true, easExecutor });
    // If it waited, this test would timeout. The fact it completes means it didn't wait.
    expect(result.buildId).toBe("build-789");
    // Verify no build:view call was made (would be waiting)
    for (const call of easExecutor.mock.calls) {
      const args = (call[1] as string[]).join(" ");
      expect(args).not.toContain("build:view");
    }
  });

  it("app-store dry-run reports missing ipa path without mutating", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const ascExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
      }),
    });

    const result = await runBuild({ root, mode: "app-store", confirm: false, ascExecutor });
    expect(result).toMatchObject({
      dryRun: true,
      mode: "app-store",
      authenticated: true,
      authProvider: "ASC",
      detail: expect.stringContaining("No iOS workspace or project found"),
    });
  });

  it("app-store confirm blocks on android", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);

    const result = await runBuild({ root, platform: "android", mode: "app-store", ipaPath: "/tmp/App.ipa", confirm: true });
    expect(result).toMatchObject({
      dryRun: false,
      mode: "app-store",
      authenticated: false,
      authProvider: "ASC",
      detail: 'Build mode "app-store" is only supported for iOS',
    });
  });

  it("app-store confirm uploads an ipa after resolving config and ASC app id", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "6805747041", type: "apps", attributes: { bundleId: "com.example.capabilityfixture", name: "Example App" } }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "ver-1", type: "appStoreVersions", attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.2.3" } }],
        }),
      })
      .mockResolvedValueOnce({ stdout: "" });

    const result = await runBuild({
      root,
      mode: "app-store",
      ipaPath: "/tmp/App.ipa",
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.2.3",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
    });

    expect(result).toMatchObject({
      dryRun: false,
      mode: "app-store",
      authenticated: true,
      authProvider: "ASC",
      detail: "IPA upload started for App Store Connect app 6805747041 version 1.2.3",
    });
    expect(ascExecutor).toHaveBeenNthCalledWith(2, "asc", [
      "apps", "list", "--bundle-id", "com.example.capabilityfixture", "--paginate", "--output", "json",
    ], {});
    expect(ascExecutor).toHaveBeenNthCalledWith(3, "asc", [
      "versions", "list", "--app", "6805747041",
      "--state", "DEVELOPER_REJECTED,MISSING_EXPORT_COMPLIANCE,PREPARE_FOR_SUBMISSION,READY_FOR_REVIEW,REJECTED,REMOVED_FROM_SALE,WAITING_FOR_REVIEW",
      "--paginate", "--output", "json",
    ], {});
    expect(ascExecutor).toHaveBeenNthCalledWith(4, "asc", [
      "publish", "appstore",
      "--app", "6805747041",
      "--ipa", "/tmp/App.ipa",
      "--version", "1.2.3",
      "--confirm",
    ], {});
  });

  it("app-store dry-run describes upload-only explicitly for an existing ipa", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    const ascExecutor = vi.fn().mockResolvedValue({
      stdout: JSON.stringify({
        credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
      }),
    });

    const result = await runBuild({
      root,
      mode: "app-store",
      uploadOnly: true,
      ipaPath: "/tmp/App.ipa",
      confirm: false,
      ascExecutor,
    });

    expect(result.detail).toContain("without attaching/publishing");
  });

  it("app-store confirm auto-detects the local workspace and scheme when no ipa is provided", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "App.xcworkspace"), { recursive: true });
    await fs.mkdir(path.join(root, "ios", "App.xcodeproj"), { recursive: true });
    await fs.writeFile(
      path.join(root, "ios", "App.xcodeproj", "project.pbxproj"),
      `name = "Bundle React Native code and images";
shellScript = "if [[ \\"$CONFIGURATION\\" = *Debug* ]]; then\\n  export SKIP_BUNDLING=1\\nfi\\nRN_XCODE_SCRIPT=\\"$(\\"$NODE_BINARY\\" --print \\"require('path').dirname(require.resolve('react-native/package.json')) + '/scripts/react-native-xcode.sh'\\")\\"\\n\\"$RN_XCODE_SCRIPT\\"\\n";
`,
      "utf8"
    );

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "6805747041", type: "apps", attributes: { bundleId: "com.example.capabilityfixture", name: "Example App" } }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "ver-1", type: "appStoreVersions", attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.2.3" } }],
        }),
      })
      .mockResolvedValueOnce({ stdout: "" });

    const result = await runBuild({
      root,
      mode: "app-store",
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.2.3",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
      xcodeListExecutor: async () => ({
        stdout: JSON.stringify({ workspace: { schemes: ["App"] } }),
        stderr: "",
      }),
    });

    expect(result).toMatchObject({
      dryRun: false,
      mode: "app-store",
      authenticated: true,
      authProvider: "ASC",
      detail: "Local iOS build and App Store upload started for app 6805747041 version 1.2.3 using scheme App",
    });
    expect(ascExecutor).toHaveBeenNthCalledWith(4, "asc", [
      "publish", "appstore",
      "--app", "6805747041",
      "--version", "1.2.3",
      "--scheme", "App",
      "--confirm",
      "--workspace", path.join(root, "ios", "App.xcworkspace"),
    ], { cwd: root });
  });

  it("app-store confirm prefers the local metadata version directory over expo.version", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "App.xcworkspace"), { recursive: true });
    await fs.mkdir(path.join(root, "ios", "App.xcodeproj"), { recursive: true });
    await fs.writeFile(
      path.join(root, "ios", "App.xcodeproj", "project.pbxproj"),
      `name = "Bundle React Native code and images";
shellScript = "if [[ \\"$CONFIGURATION\\" = *Debug* ]]; then\\n  export SKIP_BUNDLING=1\\nfi\\nRN_XCODE_SCRIPT=\\"$(\\"$NODE_BINARY\\" --print \\"require('path').dirname(require.resolve('react-native/package.json')) + '/scripts/react-native-xcode.sh'\\")\\"\\n\\"$RN_XCODE_SCRIPT\\"\\n";
`,
      "utf8"
    );
    await fs.mkdir(path.join(root, "store", "ios", "metadata", "version", "1.0"), { recursive: true });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "6805747041", type: "apps", attributes: { bundleId: "com.example.capabilityfixture", name: "Example App" } }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "ver-1", type: "appStoreVersions", attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.0.0" } }],
        }),
      })
      .mockResolvedValueOnce({ stdout: "" });

    await runBuild({
      root,
      mode: "app-store",
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.0.0",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
      xcodeListExecutor: async () => ({
        stdout: JSON.stringify({ workspace: { schemes: ["App"] } }),
        stderr: "",
      }),
    });

    expect(ascExecutor).toHaveBeenNthCalledWith(4, "asc", [
      "publish", "appstore",
      "--app", "6805747041",
      "--version", "1.0.0",
      "--scheme", "App",
      "--confirm",
      "--workspace", path.join(root, "ios", "App.xcworkspace"),
    ], { cwd: root });
  });

  it("app-store blocks before upload when the local iOS project lacks a release bundle phase", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "App.xcworkspace"), { recursive: true });
    await fs.mkdir(path.join(root, "ios", "App.xcodeproj"), { recursive: true });
    await fs.writeFile(path.join(root, "ios", "App.xcodeproj", "project.pbxproj"), "buildSettings = {};\n", "utf8");

    const ascExecutor = vi.fn().mockResolvedValueOnce({
      stdout: JSON.stringify({
        credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
      }),
    });

    const result = await runBuild({
      root,
      mode: "app-store",
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.2.3",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
      xcodeListExecutor: async () => ({
        stdout: JSON.stringify({ workspace: { schemes: ["App"] } }),
        stderr: "",
      }),
    });

    expect(result.authProvider).toBe("ASC");
    expect(result.detail).toContain('Missing "Bundle React Native code and images" build phase');
    expect(ascExecutor).toHaveBeenCalledTimes(1);
  });

  it("app-store confirm upload-only blocks clearly when no ipa is provided", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "App.xcworkspace"), { recursive: true });
    await fs.mkdir(path.join(root, "ios", "App.xcodeproj"), { recursive: true });
    await fs.writeFile(
      path.join(root, "ios", "App.xcodeproj", "project.pbxproj"),
      `name = "Bundle React Native code and images";
shellScript = "if [[ \\"$CONFIGURATION\\" = *Debug* ]]; then\\n  export SKIP_BUNDLING=1\\nfi\\nRN_XCODE_SCRIPT=\\"$(\\"$NODE_BINARY\\" --print \\"require('path').dirname(require.resolve('react-native/package.json')) + '/scripts/react-native-xcode.sh'\\")\\"\\n\\"$RN_XCODE_SCRIPT\\"\\n";
`,
      "utf8"
    );

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "6805747041", type: "apps", attributes: { bundleId: "com.example.capabilityfixture", name: "Example App" } }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "ver-1", type: "appStoreVersions", attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.2.3" } }],
        }),
      });

    const result = await runBuild({
      root,
      mode: "app-store",
      uploadOnly: true,
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.2.3",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
      xcodeListExecutor: async () => ({
        stdout: JSON.stringify({ workspace: { schemes: ["App"] } }),
        stderr: "",
      }),
    });

    expect(result.statusCode).toBe("upload_only_requires_ipa");
    expect(result.detail).toContain("Upload-only currently requires --ipa");
  });

  it("app-store prefers the editable ASC version over local metadata when they differ", async () => {
    const root = await useTempFixture("capability-fixture");
    cleanupDirs.push(root);
    await fs.mkdir(path.join(root, "ios", "App.xcworkspace"), { recursive: true });
    await fs.mkdir(path.join(root, "ios", "App.xcodeproj"), { recursive: true });
    await fs.writeFile(
      path.join(root, "ios", "App.xcodeproj", "project.pbxproj"),
      `name = "Bundle React Native code and images";
shellScript = "if [[ \\"$CONFIGURATION\\" = *Debug* ]]; then\\n  export SKIP_BUNDLING=1\\nfi\\nRN_XCODE_SCRIPT=\\"$(\\"$NODE_BINARY\\" --print \\"require('path').dirname(require.resolve('react-native/package.json')) + '/scripts/react-native-xcode.sh'\\")\\"\\n\\"$RN_XCODE_SCRIPT\\"\\n";
`,
      "utf8"
    );
    await fs.mkdir(path.join(root, "store", "ios", "metadata", "version", "1.0"), { recursive: true });

    const ascExecutor = vi.fn()
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          credentials: [{ name: "automated-app-submission", isDefault: true, validation: "works" }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "6805747041", type: "apps", attributes: { bundleId: "com.example.capabilityfixture", name: "Example App" } }],
        }),
      })
      .mockResolvedValueOnce({
        stdout: JSON.stringify({
          data: [{ id: "ver-1", type: "appStoreVersions", attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.0.0" } }],
        }),
      })
      .mockResolvedValueOnce({ stdout: "" });

    await runBuild({
      root,
      mode: "app-store",
      confirm: true,
      ascExecutor,
      expoConfigExecutor: async () => ({
        stdout: JSON.stringify({
          version: "1.0.0",
          ios: { bundleIdentifier: "com.example.capabilityfixture" },
        }),
        stderr: "",
      }),
      xcodeListExecutor: async () => ({
        stdout: JSON.stringify({ workspace: { schemes: ["App"] } }),
        stderr: "",
      }),
    });

    expect(ascExecutor).toHaveBeenNthCalledWith(4, "asc", [
      "publish", "appstore",
      "--app", "6805747041",
      "--version", "1.0.0",
      "--scheme", "App",
      "--confirm",
      "--workspace", path.join(root, "ios", "App.xcworkspace"),
    ], { cwd: root });
  });
});
