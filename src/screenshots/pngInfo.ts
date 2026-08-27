import { promises as fs } from "node:fs";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface PngInfo {
  isPng: boolean;
  width?: number;
  height?: number;
}

/** Reads just enough of a file to confirm it's a PNG and extract its declared dimensions. */
export async function readPngInfo(filePath: string): Promise<PngInfo> {
  let handle;
  try {
    handle = await fs.open(filePath, "r");
    const buffer = Buffer.alloc(24);
    const { bytesRead } = await handle.read(buffer, 0, 24, 0);
    if (bytesRead < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return { isPng: false };
    }
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return { isPng: true, width, height };
  } catch {
    return { isPng: false };
  } finally {
    await handle?.close();
  }
}
