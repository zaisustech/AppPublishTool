import sharp from "sharp";
import { promises as fs } from "node:fs";

export interface CompressOptions {
  /** Maximum file size in bytes (default: 1.5MB). */
  maxBytes?: number;
  /** Starting JPEG quality (default: 85). Reduced iteratively until under maxBytes. */
  startQuality?: number;
  /** Minimum JPEG quality to try (default: 60). */
  minQuality?: number;
}

export interface CompressResult {
  inputSize: number;
  outputSize: number;
  quality: number;
  compressed: boolean;
}

const DEFAULT_MAX_BYTES = 1.5 * 1024 * 1024; // 1.5MB

/**
 * Compresses a PNG screenshot to JPEG, iteratively reducing quality
 * until the file is under maxBytes. Skips if already under limit.
 */
export async function compressScreenshot(
  inputPath: string,
  outputPath: string,
  options: CompressOptions = {}
): Promise<CompressResult> {
  const {
    maxBytes = DEFAULT_MAX_BYTES,
    startQuality = 85,
    minQuality = 60,
  } = options;

  const inputStat = await fs.stat(inputPath);
  const inputSize = inputStat.size;

  // If already under limit, just copy as-is
  if (inputSize <= maxBytes) {
    await fs.copyFile(inputPath, outputPath);
    return { inputSize, outputSize: inputSize, quality: 100, compressed: false };
  }

  // Iteratively reduce quality until under maxBytes
  let quality = startQuality;
  let lastBuffer: Buffer | null = null;

  while (quality >= minQuality) {
    const buffer = await sharp(inputPath)
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();

    if (buffer.length <= maxBytes) {
      await fs.writeFile(outputPath, buffer);
      return {
        inputSize,
        outputSize: buffer.length,
        quality,
        compressed: true,
      };
    }

    lastBuffer = buffer;
    quality -= 5;
  }

  // Use minimum quality if nothing worked
  if (lastBuffer) {
    await fs.writeFile(outputPath, lastBuffer);
    return {
      inputSize,
      outputSize: lastBuffer.length,
      quality: minQuality,
      compressed: true,
    };
  }

  // Fallback: just copy
  await fs.copyFile(inputPath, outputPath);
  return { inputSize, outputSize: inputSize, quality: minQuality, compressed: false };
}

/**
 * Batch-compress multiple screenshots.
 */
export async function compressScreenshots(
  files: Array<{ input: string; output: string }>,
  options: CompressOptions = {}
): Promise<CompressResult[]> {
  const results: CompressResult[] = [];
  for (const file of files) {
    const result = await compressScreenshot(file.input, file.output, options);
    results.push(result);
  }
  return results;
}
