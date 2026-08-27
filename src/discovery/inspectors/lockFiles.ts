import path from "node:path";
import { readIfExists } from "./fsSafe.js";

const LOCK_FILE_NAMES = [
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
] as const;

export interface LockFileInfo {
  name: string;
  present: boolean;
  path: string;
}

export async function inspectLockFiles(root: string): Promise<LockFileInfo[]> {
  const results: LockFileInfo[] = [];
  for (const name of LOCK_FILE_NAMES) {
    const filePath = path.join(root, name);
    const file = await readIfExists(filePath);
    results.push({ name, present: file.present, path: filePath });
  }
  return results;
}
