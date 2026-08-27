import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { ValidateFunction } from "ajv";
import { ScreenshotManifest } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, "..", "..", "schemas", "screenshot-manifest.schema.json");

interface AjvInstance {
  compile(schema: unknown): ValidateFunction;
}
interface AjvConstructor {
  new (opts?: Record<string, unknown>): AjvInstance;
}

// ajv ships as CJS with no package.json "exports" map; requiring it directly
// sidesteps a default-export interop quirk between its type declarations and
// TypeScript's NodeNext resolution that otherwise misidentifies the class
// export as the whole module namespace.
const require = createRequire(import.meta.url);
const AjvClass = require("ajv") as AjvConstructor;

let cachedValidator: ValidateFunction | undefined;

async function getValidator(): Promise<ValidateFunction> {
  if (cachedValidator) return cachedValidator;
  const raw = await fs.readFile(SCHEMA_PATH, "utf8");
  const schema = JSON.parse(raw);
  const ajv = new AjvClass({ strict: false, allErrors: true });
  const validator = ajv.compile(schema);
  cachedValidator = validator;
  return validator;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: string[];
}

/** Validates a manifest's shape against schemas/screenshot-manifest.schema.json. */
export async function validateManifestSchema(manifest: unknown): Promise<SchemaValidationResult> {
  const validate = await getValidator();
  const valid = validate(manifest);
  return {
    valid: Boolean(valid),
    errors: (validate.errors ?? []).map((e) => `${e.instancePath || "<root>"} ${e.message}`),
  };
}

export interface SourceValidationResult {
  valid: boolean;
  missing: string[];
}

/**
 * Rejects a manifest entry whose `source` does not correspond to a captured
 * raw screenshot — a dangling reference must be caught before render, not
 * discovered as a broken image at render time.
 */
export function validateManifestSources(
  manifest: ScreenshotManifest,
  capturedFiles: string[]
): SourceValidationResult {
  const capturedSet = new Set(capturedFiles.map((f) => path.normalize(f)));
  const allSources = manifest.screens.flatMap((s) => [s.source, ...(s.sources ?? [])]);
  const missing = allSources.filter((source) => !capturedSet.has(path.normalize(source)));

  return { valid: missing.length === 0, missing };
}
