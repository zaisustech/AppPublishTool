import { describe, it, expect, vi } from "vitest";
import { uploadRelease } from "../../../src/integrations/gpc/releases.js";

describe("gpc releases upload integration", () => {
  it("passes the expected args for a validated upload", async () => {
    const executor = vi.fn().mockResolvedValue({ stdout: JSON.stringify({ versionCode: 42 }) });

    const result = await uploadRelease({
      packageName: "com.example.app",
      filePath: "/tmp/app-release.aab",
      track: "production",
      serviceAccountPath: "/tmp/service-account.json",
      validateOnly: true,
    }, executor);

    expect(result.versionCode).toBe("42");
    expect(executor).toHaveBeenCalledWith("gpc", [
      "--app",
      "com.example.app",
      "--json",
      "--no-interactive",
      "--yes",
      "releases",
      "upload",
      "/tmp/app-release.aab",
      "--track",
      "production",
      "--service-account",
      "/tmp/service-account.json",
      "--validate-only",
    ], {});
  });
});
