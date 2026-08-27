import { promises as fs } from "node:fs";
import path from "node:path";

export interface FileRead {
  present: boolean;
  path: string;
  raw?: string;
}

/** Reads a file if it exists, never throws — absence is a normal, expected outcome. */
export async function readIfExists(filePath: string): Promise<FileRead> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return { present: true, path: filePath, raw };
  } catch {
    return { present: false, path: filePath };
  }
}

export interface JsonRead<T> extends FileRead {
  json?: T;
  parseError?: string;
}

/** Reads and parses a JSON file if present; a malformed file is reported, never thrown. */
export async function readJsonIfExists<T = unknown>(filePath: string): Promise<JsonRead<T>> {
  const file = await readIfExists(filePath);
  if (!file.present || file.raw === undefined) {
    return file;
  }
  try {
    return { ...file, json: JSON.parse(file.raw) as T };
  } catch (err) {
    return { ...file, parseError: err instanceof Error ? err.message : String(err) };
  }
}

export async function dirExists(dirPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

/** Finds the first of several candidate app.config.* files that exists in a project. */
export async function firstExisting(root: string, candidates: string[]): Promise<string | null> {
  for (const candidate of candidates) {
    const full = path.join(root, candidate);
    try {
      await fs.access(full);
      return full;
    } catch {
      // not present, try next candidate
    }
  }
  return null;
}
