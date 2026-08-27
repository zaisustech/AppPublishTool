import { promises as fs } from "node:fs";
import { readPngInfo } from "./pngInfo.js";
import { findTemplate, ScreenshotManifest } from "./types.js";
import { RenderTelemetry } from "./renderer/index.js";

/** Below this upscale factor, a source image being scaled up to fill its slot is unremarkable. */
const SOURCE_UPSCALE_WARNING_THRESHOLD = 1.5;

export interface DimensionRequirement {
  width: number;
  height: number;
}

export interface FileValidationResult {
  path: string;
  templateId: string;
  exists: boolean;
  isPng: boolean;
  dimensionsMatch: boolean;
  requiredDimensions?: DimensionRequirement;
  actualDimensions?: { width: number; height: number };
  textOverflow: boolean;
  errors: string[];
  /**
   * Quality heads-ups that don't block use (unlike `errors`) — e.g. a source
   * screenshot small enough that filling its slot required a large upscale,
   * which looks soft/zoomed rather than crisp. Never affects `valid`.
   */
  warnings: string[];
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
}

async function validateFile(telemetry: RenderTelemetry): Promise<FileValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const template = findTemplate(telemetry.templateId);
  const requiredDimensions = template ? { width: template.canvasWidth, height: template.canvasHeight } : undefined;
  if (!requiredDimensions) {
    errors.push(`unknown template "${telemetry.templateId}" — cannot determine required dimensions`);
  }

  if (telemetry.sourceUpscaleFactor !== undefined && telemetry.sourceUpscaleFactor > SOURCE_UPSCALE_WARNING_THRESHOLD) {
    warnings.push(
      `source screenshot was scaled up ${telemetry.sourceUpscaleFactor.toFixed(1)}x to fill its slot — it will look soft; consider a higher-resolution capture`
    );
  }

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
      templateId: telemetry.templateId,
      exists: false,
      isPng: false,
      dimensionsMatch: false,
      requiredDimensions,
      textOverflow: telemetry.textOverflow,
      errors,
      warnings,
    };
  }

  const pngInfo = await readPngInfo(telemetry.outputPath);
  if (!pngInfo.isPng) {
    errors.push("file is not a valid PNG");
  }

  const dimensionsMatch =
    Boolean(requiredDimensions) &&
    pngInfo.isPng &&
    pngInfo.width === requiredDimensions!.width &&
    pngInfo.height === requiredDimensions!.height;
  if (requiredDimensions && pngInfo.isPng && !dimensionsMatch) {
    errors.push(
      `dimensions ${pngInfo.width}x${pngInfo.height} do not match required ${requiredDimensions.width}x${requiredDimensions.height}`
    );
  }

  if (telemetry.textOverflow) {
    errors.push("text overflow detected in rendered copy");
  }

  return {
    path: telemetry.outputPath,
    templateId: telemetry.templateId,
    exists,
    isPng: pngInfo.isPng,
    dimensionsMatch,
    requiredDimensions,
    actualDimensions: pngInfo.isPng ? { width: pngInfo.width!, height: pngInfo.height! } : undefined,
    textOverflow: telemetry.textOverflow,
    errors,
    warnings,
  };
}

/**
 * Validates a rendered screenshot set: file existence, PNG format, required
 * dimensions (looked up per-file from the template it actually rendered
 * with, since a manifest can mix templates), expected image count, and text
 * overflow. Any failure makes the whole report `valid: false` — validation
 * failures block downstream use, they are never merely a warning. Quality
 * heads-ups (like a low-resolution source) are reported separately as
 * `warnings` and never affect `valid`.
 */
export async function validateScreenshots(options: ValidateOptions): Promise<ValidationReport> {
  const files = await Promise.all(options.rendered.map((telemetry) => validateFile(telemetry)));

  const expectedCount = options.manifest.screens.length;
  const actualCount = options.rendered.length;
  const countMatches = expectedCount === actualCount;

  const valid = countMatches && files.every((f) => f.errors.length === 0);

  return { files, expectedCount, actualCount, countMatches, valid };
}
