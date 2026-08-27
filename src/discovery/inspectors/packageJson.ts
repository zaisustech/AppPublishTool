import path from "node:path";
import { readJsonIfExists } from "./fsSafe.js";

export interface PackageJsonInfo {
  present: boolean;
  path: string;
  name?: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

export async function inspectPackageJson(root: string): Promise<PackageJsonInfo> {
  const filePath = path.join(root, "package.json");
  const file = await readJsonIfExists<{
    name?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  }>(filePath);

  if (!file.present || !file.json) {
    return { present: false, path: filePath, dependencies: {}, devDependencies: {} };
  }

  return {
    present: true,
    path: filePath,
    name: file.json.name,
    dependencies: file.json.dependencies ?? {},
    devDependencies: file.json.devDependencies ?? {},
  };
}
