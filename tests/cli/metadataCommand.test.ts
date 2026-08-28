import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

// runMetadataApplyCommand has no executor-injection point (it always uses the
// real defaultAscCommandExecutor), so ASC itself is mocked at the module
// level to test the CLI's own logic in isolation — specifically, that it
// passes the real bundle-identifier fact status to findAscApp rather than a
// hardcoded "VERIFIED" literal.
const findAscAppMock = vi.fn();
vi.mock("../../src/integrations/asc/index.js", () => ({
  findAscApp: (...args: unknown[]) => findAscAppMock(...args),
  checkAscAuth: vi.fn().mockResolvedValue({ authenticated: true }),
  checkAscToolAvailable: vi.fn().mockResolvedValue({ available: true }),
}));
// findAppInfo is used by the command under test, and findEditableVersion by
// runMetadataApply further down the call chain — both live in this module,
// so both need mocking to keep a "found: true" findAscApp result from
// falling through to a real `asc` invocation.
vi.mock("../../src/integrations/asc/metadata.js", () => ({
  findAppInfo: vi.fn().mockResolvedValue({ found: true, appInfoId: "info-1" }),
  findEditableVersion: vi.fn().mockResolvedValue({ found: false }),
  listAppInfoLocalizations: vi.fn().mockResolvedValue([]),
}));

const { runMetadataApplyCommand } = await import("../../src/cli/commands/metadata.js");

const cleanupDirs: string[] = [];
afterEach(async () => {
  vi.clearAllMocks();
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function writeFacts(bundleIdStatus: string): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-metadata-cmd-"));
  const publisherDir = path.join(root, ".publisher");
  await fs.mkdir(publisherDir, { recursive: true });
  await fs.writeFile(
    path.join(publisherDir, "app-facts.json"),
    JSON.stringify({
      schemaVersion: 1,
      project: { type: "expo", name: "Test App" },
      platforms: {
        ios: {
          enabled: true,
          bundleIdentifier: { value: "com.example.app", status: bundleIdStatus, evidence: [] },
        },
      },
      capabilities: [],
      privacy: {},
      analysis: { understandingScore: 50 },
      blockers: [],
      conflicts: [],
      storeResources: [],
    }, null, 2)
  );
  return root;
}

describe("zapp metadata apply CLI command", () => {
  it("passes the real bundle-identifier fact status to findAscApp, not a hardcoded VERIFIED", async () => {
    const root = await writeFacts("INFERRED");
    cleanupDirs.push(root);
    findAscAppMock.mockResolvedValue({ found: false, refusal: "Bundle identifier status is INFERRED, must be VERIFIED before lookup" });

    await runMetadataApplyCommand(root, false);

    expect(findAscAppMock).toHaveBeenCalledWith("com.example.app", "INFERRED");
  });

  it("passes VERIFIED through unchanged when the fact really is verified", async () => {
    const root = await writeFacts("VERIFIED");
    cleanupDirs.push(root);
    findAscAppMock.mockResolvedValue({ found: true, appId: "app-1" });

    await runMetadataApplyCommand(root, false);

    expect(findAscAppMock).toHaveBeenCalledWith("com.example.app", "VERIFIED");
  });
});
