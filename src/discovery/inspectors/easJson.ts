import path from "node:path";
import { readJsonIfExists } from "./fsSafe.js";

export interface EasJsonInfo {
  present: boolean;
  path: string;
  json?: unknown;
}

export async function inspectEasJson(root: string): Promise<EasJsonInfo> {
  const filePath = path.join(root, "eas.json");
  const file = await readJsonIfExists(filePath);
  return { present: file.present, path: filePath, json: file.json };
}
