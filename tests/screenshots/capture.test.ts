import { describe, it, expect, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { captureScreenshots } from "../../src/screenshots/capture.js";

const cleanupDirs: string[] = [];
afterEach(async () => {
  await Promise.all(cleanupDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "zapp-capture-"));
  cleanupDirs.push(dir);
  return dir;
}

describe("captureScreenshots", () => {
  it("writes a captured screenshot from a simulator to the raw-screenshots directory", async () => {
    const rawDir = await tempDir();

    const result = await captureScreenshots({
      rawDir,
      requestedScreens: ["home"],
      simulatorExecutor: async (outputPath) => {
        await fs.writeFile(outputPath, Buffer.from("fake-png-bytes"));
      },
      tryEmulator: false,
    });

    expect(result.captured).toHaveLength(1);
    expect(result.captured[0]).toMatchObject({ name: "home.png", source: "ios-simulator" });
    await expect(fs.stat(path.join(rawDir, "home.png"))).resolves.toBeTruthy();
    expect(result.gaps).toEqual([]);
  });

  it("writes a captured screenshot from an emulator when the simulator is unavailable", async () => {
    const rawDir = await tempDir();

    const result = await captureScreenshots({
      rawDir,
      requestedScreens: ["home"],
      simulatorExecutor: async () => {
        throw new Error("no simulator booted");
      },
      emulatorExecutor: async (outputPath) => {
        await fs.writeFile(outputPath, Buffer.from("fake-png-bytes"));
      },
    });

    expect(result.captured).toHaveLength(1);
    expect(result.captured[0]).toMatchObject({ name: "home.png", source: "android-emulator" });
  });

  it("succeeds using only developer-provided files when no simulator/emulator is available", async () => {
    const rawDir = await tempDir();
    await fs.writeFile(path.join(rawDir, "onboarding.png"), Buffer.from("provided-bytes"));

    const result = await captureScreenshots({
      rawDir,
      requestedScreens: [],
      trySimulator: false,
      tryEmulator: false,
    });

    expect(result.captured).toEqual([
      { name: "onboarding.png", path: path.join(rawDir, "onboarding.png"), source: "provided" },
    ]);
    expect(result.gaps).toEqual([]);
  });

  it("reports a gap instead of fabricating a placeholder when a screen cannot be captured by any means", async () => {
    const rawDir = await tempDir();

    const result = await captureScreenshots({
      rawDir,
      requestedScreens: ["missing-screen"],
      simulatorExecutor: async () => {
        throw new Error("unavailable");
      },
      emulatorExecutor: async () => {
        throw new Error("unavailable");
      },
    });

    expect(result.captured).toEqual([]);
    expect(result.gaps).toEqual([
      { name: "missing-screen.png", reason: expect.stringContaining("no provided file") },
    ]);
    await expect(fs.stat(path.join(rawDir, "missing-screen.png"))).rejects.toThrow();
  });

  it("prefers an already-provided file over attempting a simulator/emulator capture", async () => {
    const rawDir = await tempDir();
    await fs.writeFile(path.join(rawDir, "home.png"), Buffer.from("real-provided-bytes"));

    let simulatorCalled = false;
    const result = await captureScreenshots({
      rawDir,
      requestedScreens: ["home"],
      simulatorExecutor: async () => {
        simulatorCalled = true;
      },
    });

    expect(simulatorCalled).toBe(false);
    expect(result.captured).toHaveLength(1);
    expect(result.captured[0].source).toBe("provided");
  });

  it("imports screenshots found elsewhere in the workspace via importFromDir", async () => {
    const rawDir = await tempDir();
    const workspaceDir = await tempDir();
    await fs.mkdir(path.join(workspaceDir, "ios-screens"), { recursive: true });
    await fs.writeFile(path.join(workspaceDir, "ios-screens", "onboarding.png"), Buffer.from("real-bytes"));
    await fs.writeFile(path.join(workspaceDir, "home.jpg"), Buffer.from("real-bytes-2"));
    await fs.writeFile(path.join(workspaceDir, "notes.txt"), "not an image");

    const result = await captureScreenshots({
      rawDir,
      importFromDir: workspaceDir,
      trySimulator: false,
      tryEmulator: false,
    });

    const names = result.captured.map((c) => c.name).sort();
    expect(names).toEqual(["home.jpg", "onboarding.png"]);
    expect(result.captured.every((c) => c.source === "imported")).toBe(true);
    await expect(fs.stat(path.join(rawDir, "onboarding.png"))).resolves.toBeTruthy();
    await expect(fs.stat(path.join(rawDir, "home.jpg"))).resolves.toBeTruthy();
    expect(result.importSkips).toEqual([]);
  });

  it("skips (does not overwrite) an imported file whose name collides with an existing raw screenshot", async () => {
    const rawDir = await tempDir();
    const workspaceDir = await tempDir();
    await fs.writeFile(path.join(rawDir, "home.png"), Buffer.from("original-bytes"));
    await fs.writeFile(path.join(workspaceDir, "home.png"), Buffer.from("different-bytes"));

    const result = await captureScreenshots({
      rawDir,
      importFromDir: workspaceDir,
      trySimulator: false,
      tryEmulator: false,
    });

    expect(result.importSkips).toHaveLength(1);
    expect(result.importSkips[0].name).toBe("home.png");
    const rawContent = await fs.readFile(path.join(rawDir, "home.png"), "utf8");
    expect(rawContent).toBe("original-bytes");
  });
});
