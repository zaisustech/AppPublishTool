import { promises as fs } from "node:fs";
import path from "node:path";
import { PUBLISHER_DIR } from "./appFacts.js";

export const EAS_STATE_FILENAME = "eas-state.json";

export interface EasState {
  ios?: {
    lastBuildId?: string;
    lastSubmissionId?: string;
  };
  android?: {
    lastBuildId?: string;
    lastSubmissionId?: string;
  };
}

function easStatePath(root: string): string {
  return path.join(root, PUBLISHER_DIR, EAS_STATE_FILENAME);
}

/**
 * Reads the EAS state from .publisher/eas-state.json.
 * Returns a sensible default (empty state) if the file does not exist.
 */
export async function readEasState(root: string): Promise<EasState> {
  try {
    const raw = await fs.readFile(easStatePath(root), "utf8");
    return JSON.parse(raw) as EasState;
  } catch {
    return {};
  }
}

/**
 * Writes the EAS state to .publisher/eas-state.json.
 * Creates the .publisher/ directory if it does not exist.
 */
export async function writeEasState(root: string, state: EasState): Promise<string> {
  const dir = path.join(root, PUBLISHER_DIR);
  await fs.mkdir(dir, { recursive: true });
  const filePath = easStatePath(root);
  await fs.writeFile(filePath, JSON.stringify(state, null, 2) + "\n", "utf8");
  return filePath;
}
