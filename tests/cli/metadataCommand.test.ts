import { describe, it, expect, vi, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

const findAscAppMock = vi.fn();
const runMetadataPlanMock = vi.fn();
const runMetadataApplyMock = vi.fn();

vi.mock("../../src/integrations/asc/index.js", () => ({
  findAscApp: (...args: unknown[]) => findAscAppMock(...args),
  checkAscAuth: vi.fn().mockResolvedValue({ authenticated: true }),
  checkAscToolAvailable: vi.fn().mockResolvedValue({ available: true }),
}));

vi.mock("../../src/metadata/plan.js", () => ({
  runMetadataPlan: (...args: unknown[]) => runMetadataPlanMock(...args),
}));

vi.mock("../../src/metadata/apply.js", () => ({
  runMetadataApply: (...args: unknown[]) => runMetadataApplyMock(...args),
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
  it("passes the real bundle-identifier fact status to findAscApp", async () => {
    const root = await writeFacts("INFERRED");
    cleanupDirs.push(root);

    runMetadataPlanMock.mockResolvedValue({
      versionString: "1.2.3",
      locales: [],
      categoriesValid: true,
      categoryErrors: [],
      categoriesFile: null,
      ageRatingValid: true,
      ageRatingErrors: [],
      ageRatingFile: null,
      android: null,
      valid: true,
    });
    findAscAppMock.mockResolvedValue({
      found: false,
      refusal: "Bundle identifier status is INFERRED, must be VERIFIED before lookup",
    });

    await runMetadataApplyCommand(root, false);

    expect(findAscAppMock).toHaveBeenCalledWith("com.example.app", "INFERRED");
  });

  it("runs metadata apply with appId only and no appInfoId lookup", async () => {
    const root = await writeFacts("VERIFIED");
    cleanupDirs.push(root);

    runMetadataPlanMock.mockResolvedValue({
      versionString: "1.2.3",
      locales: [],
      categoriesValid: true,
      categoryErrors: [],
      categoriesFile: null,
      ageRatingValid: true,
      ageRatingErrors: [],
      ageRatingFile: null,
      android: null,
      valid: true,
    });
    findAscAppMock.mockResolvedValue({ found: true, appId: "6805747041" });
    runMetadataApplyMock.mockResolvedValue({
      metadataPush: { pushed: true, detail: "Would push iOS metadata tree for version 1.2.3" },
      categoriesApplied: null,
      ageRatingApplied: null,
      androidValidation: null,
      androidPush: null,
      executed: [],
    });

    await runMetadataApplyCommand(root, false);

    expect(runMetadataApplyMock).toHaveBeenCalledWith(expect.objectContaining({
      root,
      appId: "6805747041",
      confirm: false,
    }));
    expect(runMetadataApplyMock.mock.calls[0]?.[0]).not.toHaveProperty("appInfoId");
  });
});
