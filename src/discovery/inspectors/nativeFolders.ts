import path from "node:path";
import { dirExists, readIfExists } from "./fsSafe.js";

export interface NativeFoldersInfo {
  ios: { present: boolean; infoPlist?: { present: boolean; path: string; raw?: string } };
  android: { present: boolean; manifest?: { present: boolean; path: string; raw?: string } };
}

/**
 * Detects iOS/Android native folders. Their absence is normal for a managed Expo
 * project and must never be treated as an error.
 */
export async function inspectNativeFolders(root: string): Promise<NativeFoldersInfo> {
  const iosDir = path.join(root, "ios");
  const androidDir = path.join(root, "android");

  const iosPresent = await dirExists(iosDir);
  const androidPresent = await dirExists(androidDir);

  const result: NativeFoldersInfo = {
    ios: { present: iosPresent },
    android: { present: androidPresent },
  };

  if (iosPresent) {
    // Info.plist lives under ios/<AppName>/Info.plist; we don't know <AppName> up
    // front, so this is a best-effort direct path used mainly by fixtures/tests —
    // a fuller implementation would glob for **/Info.plist.
    const plistPath = path.join(iosDir, "Info.plist");
    const plist = await readIfExists(plistPath);
    result.ios.infoPlist = { present: plist.present, path: plistPath, raw: plist.raw };
  }

  if (androidPresent) {
    const manifestPath = path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
    const manifest = await readIfExists(manifestPath);
    result.android.manifest = { present: manifest.present, path: manifestPath, raw: manifest.raw };
  }

  return result;
}
