import { promises as fs } from "node:fs";
import path from "node:path";

const SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]);
const IGNORED_DIRS = new Set([
  "node_modules",
  "ios",
  "android",
  ".git",
  "dist",
  "build",
  ".expo",
  "coverage",
]);

export interface SourceFile {
  path: string;
  content: string;
}

/**
 * Walks a project directory collecting JS/TS source file contents for capability
 * import/usage scanning. Skips node_modules and native/build directories.
 */
export async function collectSourceFiles(root: string, maxFiles = 2000): Promise<SourceFile[]> {
  const results: SourceFile[] = [];

  async function walk(dir: string): Promise<void> {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (results.length >= maxFiles) return;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name);
        if (!SOURCE_EXTENSIONS.has(ext)) continue;
        const fullPath = path.join(dir, entry.name);
        try {
          const content = await fs.readFile(fullPath, "utf8");
          results.push({ path: fullPath, content });
        } catch {
          // unreadable file, skip
        }
      }
    }
  }

  await walk(root);
  return results;
}
