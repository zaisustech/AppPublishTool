import { promises as fs } from "node:fs";
import path from "node:path";
import { Fact } from "../shared/types.js";
import { CapabilityRecord } from "../discovery/capabilities/detect.js";
import { StoreResource } from "../discovery/storeResourceModel.js";

export const APP_FACTS_SCHEMA_VERSION = 1;
export const PUBLISHER_DIR = ".publisher";
export const APP_FACTS_FILENAME = "app-facts.json";

export interface Blocker {
  code: string;
  message: string;
}

export interface AppFacts {
  schemaVersion: number;
  project: { type: string; name: string };
  platforms: {
    ios?: { enabled: boolean; bundleIdentifier: Fact<string> };
    android?: { enabled: boolean; packageName: Fact<string> };
  };
  capabilities: CapabilityRecord[];
  privacy: Record<string, unknown>;
  analysis: { understandingScore: number };
  blockers: Blocker[];
  conflicts: { field: string; fact: Fact<unknown> }[];
  storeResources: StoreResource<unknown>[];
}

export function appFactsPath(root: string): string {
  return path.join(root, PUBLISHER_DIR, APP_FACTS_FILENAME);
}

export async function writeAppFacts(root: string, facts: AppFacts): Promise<string> {
  const dir = path.join(root, PUBLISHER_DIR);
  await fs.mkdir(dir, { recursive: true });
  const filePath = appFactsPath(root);
  await fs.writeFile(filePath, JSON.stringify(facts, null, 2) + "\n", "utf8");
  return filePath;
}

export async function readAppFacts(root: string): Promise<AppFacts | null> {
  try {
    const raw = await fs.readFile(appFactsPath(root), "utf8");
    return JSON.parse(raw) as AppFacts;
  } catch {
    return null;
  }
}
