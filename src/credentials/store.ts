import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

export const ZAPP_DIR_NAME = ".zapp";
export const CREDENTIALS_FILENAME = "credentials.json";

export interface CredentialsStore {
  android?: {
    serviceAccountPath: string;
    lastVerified?: string;
  };
}

export interface IosAuthMarker {
  lastVerified: string;
}

/**
 * The directory ~/.zapp/ lives under. Overridable via ZAPP_HOME_DIR so tests
 * never read or write the real developer machine's credentials file.
 */
function zappHomeDir(): string {
  return process.env.ZAPP_HOME_DIR || os.homedir();
}

function zappCredentialsPath(): string {
  return path.join(zappHomeDir(), ZAPP_DIR_NAME, CREDENTIALS_FILENAME);
}

function publisherDir(root: string): string {
  return path.join(root, ".publisher");
}

function iosAuthMarkerPath(root: string): string {
  return path.join(publisherDir(root), "ios-auth.json");
}

/**
 * Reads the global credentials store from ~/.zapp/credentials.json.
 * Returns null if the file does not exist.
 */
export async function readCredentials(): Promise<CredentialsStore | null> {
  try {
    const raw = await fs.readFile(zappCredentialsPath(), "utf8");
    return JSON.parse(raw) as CredentialsStore;
  } catch {
    return null;
  }
}

/**
 * Writes the global credentials store to ~/.zapp/credentials.json with mode 0600.
 * Creates the ~/.zapp/ directory if it does not exist.
 */
export async function writeCredentials(store: CredentialsStore): Promise<void> {
  const dir = path.dirname(zappCredentialsPath());
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(zappCredentialsPath(), JSON.stringify(store, null, 2) + "\n", {
    mode: 0o600,
    encoding: "utf8",
  });
}

/**
 * Reads the iOS auth marker from .publisher/ios-auth.json.
 * Returns null if the file does not exist.
 */
export async function readIosAuthMarker(root: string): Promise<IosAuthMarker | null> {
  try {
    const raw = await fs.readFile(iosAuthMarkerPath(root), "utf8");
    return JSON.parse(raw) as IosAuthMarker;
  } catch {
    return null;
  }
}

/**
 * Writes the iOS auth marker to .publisher/ios-auth.json.
 * This is a non-secret marker; the actual ASC credentials are managed by `asc`.
 */
export async function writeIosAuthMarker(root: string, marker: IosAuthMarker): Promise<void> {
  const dir = publisherDir(root);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(iosAuthMarkerPath(root), JSON.stringify(marker, null, 2) + "\n", "utf8");
}

/**
 * Returns the Android service-account path from the credentials store, if configured.
 */
export async function getAndroidServiceAccountPath(): Promise<string | null> {
  const store = await readCredentials();
  return store?.android?.serviceAccountPath ?? null;
}

/**
 * Verifies that ~/.zapp/credentials.json is outside any Git-tracked directory.
 * Returns true if the file is outside the given project root.
 */
export async function isCredentialsOutsideRepo(projectRoot: string): Promise<boolean> {
  const credPath = zappCredentialsPath();
  const resolvedCred = path.resolve(credPath);
  const resolvedRoot = path.resolve(projectRoot);
  return !resolvedCred.startsWith(resolvedRoot + path.sep) && resolvedCred !== resolvedRoot;
}
