import path from "node:path";
import { promises as fsp } from "node:fs";
import { readIfExists } from "./fsSafe.js";

export interface DocInfo {
  present: boolean;
  path: string;
  raw?: string;
}

export interface DocsInfo {
  readme: DocInfo;
  /** Any top-level *.md file whose name suggests it's a PRD, e.g. "PRD.md", "Zapp-PRDv2.md". */
  prdCandidates: DocInfo[];
}

/**
 * Reads README/PRD documentation when present. These are low-precedence evidence
 * sources (see source-of-truth precedence) and must never override contradictory
 * source-code evidence without confirmation.
 */
export async function inspectDocs(root: string): Promise<DocsInfo> {
  const readmePath = path.join(root, "README.md");
  const readme = await readIfExists(readmePath);

  let prdCandidates: DocInfo[] = [];
  try {
    const entries = await fsp.readdir(root);
    const prdFiles = entries.filter(
      (name) => /\.md$/i.test(name) && /prd/i.test(name)
    );
    prdCandidates = await Promise.all(
      prdFiles.map(async (name) => {
        const full = path.join(root, name);
        const file = await readIfExists(full);
        return { present: file.present, path: full, raw: file.raw };
      })
    );
  } catch {
    prdCandidates = [];
  }

  return {
    readme: { present: readme.present, path: readmePath, raw: readme.raw },
    prdCandidates,
  };
}
