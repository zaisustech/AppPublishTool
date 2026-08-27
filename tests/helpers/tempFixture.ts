import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES_ROOT = path.join(__dirname, "..", "fixtures");

/** Copies a fixture project into a fresh temp directory so a test can safely write into it. */
export async function useTempFixture(fixtureName: string): Promise<string> {
  const src = path.join(FIXTURES_ROOT, fixtureName);
  const dest = await fs.mkdtemp(path.join(os.tmpdir(), `zapp-${fixtureName}-`));
  await fs.cp(src, dest, { recursive: true });
  return dest;
}
