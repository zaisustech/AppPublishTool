import {
  readConfig,
  writeConfig,
  resolveScreenshotsRawDir,
  resolveScreenshotsOutputDir,
  configPath,
} from "../../state/config.js";

export async function runConfigShowCommand(cwd: string): Promise<number> {
  const config = await readConfig(cwd);
  console.log(`Config file: ${configPath(cwd)}`);
  console.log(`Raw screenshots directory: ${resolveScreenshotsRawDir(cwd, config)}`);
  console.log(`Screenshots output directory: ${resolveScreenshotsOutputDir(cwd, config)}`);
  return 0;
}

export async function runConfigSetScreenshotsOutputDirCommand(cwd: string, dir: string): Promise<number> {
  const config = await readConfig(cwd);
  config.screenshotsOutputDir = dir;
  const filePath = await writeConfig(cwd, config);
  console.log(`Wrote ${filePath}`);
  console.log(`Screenshots will now render to: ${resolveScreenshotsOutputDir(cwd, config)}`);
  return 0;
}

export async function runConfigSetScreenshotsRawDirCommand(cwd: string, dir: string): Promise<number> {
  const config = await readConfig(cwd);
  config.screenshotsRawDir = dir;
  const filePath = await writeConfig(cwd, config);
  console.log(`Wrote ${filePath}`);
  console.log(`Raw screenshots will now be read from: ${resolveScreenshotsRawDir(cwd, config)}`);
  return 0;
}
