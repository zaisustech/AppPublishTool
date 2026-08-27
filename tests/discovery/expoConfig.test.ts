import { describe, it, expect } from "vitest";
import path from "node:path";
import { resolveExpoConfig } from "../../src/discovery/expoConfig.js";
import { FIXTURES_ROOT } from "../helpers/tempFixture.js";

describe("resolveExpoConfig", () => {
  it(
    "resolves ios.bundleIdentifier / android.package from a real app.config.ts project via the Expo CLI",
    async () => {
      const root = path.join(FIXTURES_ROOT, "expo-app-config-ts");
      const result = await resolveExpoConfig(root);

      expect(result.error).toBeUndefined();
      expect(result.config?.ios?.bundleIdentifier).toBe("com.example.configts");
      expect(result.config?.android?.package).toBe("com.example.configts");
    },
    30_000
  );

  it("reports an error (never throws) when the executor fails", async () => {
    const result = await resolveExpoConfig("/nonexistent", async () => {
      throw new Error("boom");
    });
    expect(result.config).toBeUndefined();
    expect(result.error).toContain("boom");
  });

  it("uses an injected executor's output instead of shelling out", async () => {
    const result = await resolveExpoConfig("/anywhere", async () => ({
      stdout: JSON.stringify({ ios: { bundleIdentifier: "com.injected.app" } }),
      stderr: "",
    }));
    expect(result.config?.ios?.bundleIdentifier).toBe("com.injected.app");
  });
});
