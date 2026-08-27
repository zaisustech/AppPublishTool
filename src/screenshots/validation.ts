import { promises as fs } from "node:fs";
import { readPngInfo } from "./pngInfo.js";
import { ScreenshotManifest } from "./types.js";
import { RenderTelemetry } from "./renderer/index.js";

export interface DimensionRequirement {
  width: number;
  height: number;
}

export interface FileValidationResult {
  path: string;
  exists: boolean;
  isPng: boolean;
  dimensionsMatch: boolean;
  actualDimensions?: { width: number; height: number };
  textOverflow: boolean;
  errors: string[];
}

export interface ValidationReport {
  files: FileValidationResult[];
  expectedCount: number;
  actualCount: number;
  countMatches: boolean;
  /** True only when every check passes — a validation failure blocks downstream use, it is never just a warning. */
  valid: boolean;
}

export interface ValidateOptions {
  manifest: ScreenshotManifest;
  rendered: RenderTelemetry[];
  requiredDimensions: DimensionRequirement;
}

async function validateFile(
  telemetry: RenderTelemetry,
  requiredDimensions: DimensionRequirement
): Promise<FileValidationResult> {
  const errors: string[] = [];

  let exists = true;
  try {
    await fs.access(telemetry.outputPath);
  } catch {
    exists = false;
    errors.push("file does not exist");
  }

  if (!exists) {
    return {
      path: telemetry.outputPath,
      exists: false,
      isPng: false,
      dimensionsMatch: false,
      textOverflow: telemetry.textOverflow,
      errors,
    };
  }

  const pngInfo = await readPngInfo(telemetry.outputPath);
  if (!pngInfo.isPng) {
    errors.push("file is not a valid PNG");
  }

  const dimensionsMatch =
    pngInfo.isPng && pngInfo.width === requiredDimensions.width && pngInfo.height === requiredDimensions.height;
  if (pngInfo.isPng && !dimensionsMatch) {
    errors.push(
      `dimensions ${pngInfo.width}x${pngInfo.height} do not match required ${requiredDimensions.width}x${requiredDimensions.height}`
    );
  }

  if (telemetry.textOverflow) {
    errors.push("text overflow detected in rendered copy");
  }

  return {
    path: telemetry.outputPath,
    exists,
    isPng: pngInfo.isPng,
    dimensionsMatch: Boolean(dimensionsMatch),
    actualDimensions: pngInfo.isPng ? { width: pngInfo.width!, height: pngInfo.height! } : undefined,
    textOverflow: telemetry.textOverflow,
    errors,
  };
}

/**
 * Validates a rendered screenshot set: file existence, PNG format, required
 * dimensions, expected image count, and text overflow. Any failure makes the
 * whole report `valid: false` — validation failures block downstream use,
 * they are never merely a warning.
 */
export async function validateScreenshots(options: ValidateOptions): Promise<ValidationReport> {
  const files = await Promise.all(
    options.rendered.map((telemetry) => validateFile(telemetry, options.requiredDimensions))
  );

  const expectedCount = options.manifest.screens.length;
  const actualCount = options.rendered.length;
  const countMatches = expectedCount === actualCount;

  const valid = countMatches && files.every((f) => f.errors.length === 0);

  return { files, expectedCount, actualCount, countMatches, valid };
}
