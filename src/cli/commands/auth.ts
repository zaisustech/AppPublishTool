import { promises as fs } from "node:fs";
import { checkAscAuth } from "../../integrations/asc/auth.js";
import { checkGpcAuth } from "../../integrations/gpc/auth.js";
import {
  writeCredentials,
  writeIosAuthMarker,
  readCredentials,
} from "../../credentials/store.js";
import { readAppFacts } from "../../state/appFacts.js";

export async function runAuthIosCommand(cwd: string, ascArgs: string[]): Promise<number> {
  console.log("Configuring iOS (App Store Connect) authentication...\n");

  // Delegate to asc auth login with the provided args
  console.log(`Running: asc auth login ${ascArgs.join(" ")}\n`);

  try {
    const { execFile } = await import("node:child_process");
    await new Promise<void>((resolve, reject) => {
      execFile("asc", ["auth", "login", ...ascArgs], { cwd }, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  } catch (err) {
    console.error(`asc auth login failed: ${(err as Error).message}`);
    return 1;
  }

  // Verify the login succeeded with a read-only auth check
  const authResult = await checkAscAuth();
  if (!authResult.authenticated) {
    console.error(`ASC auth verification failed: ${authResult.detail}`);
    console.error("Credential not stored. Fix the issue and try again.");
    return 1;
  }

  // Store only a non-secret marker in .publisher/
  await writeIosAuthMarker(cwd, {
    lastVerified: new Date().toISOString(),
  });

  console.log("iOS authentication configured successfully.");
  console.log("ASC credentials are managed by the asc CLI (stored in ~/.asc/).");
  return 0;
}

export async function runAuthAndroidCommand(
  cwd: string,
  serviceAccountPath: string
): Promise<number> {
  console.log("Configuring Android (Google Play) authentication...\n");

  // Validate the path exists
  try {
    await fs.access(serviceAccountPath);
  } catch {
    console.error(`Service account key file not found: ${serviceAccountPath}`);
    return 1;
  }

  // If discovery has already resolved a verified package name, use it for a
  // real live check (gpc has no package-independent auth check); otherwise
  // this falls back to local validation of the key file's shape.
  const facts = await readAppFacts(cwd);
  const packageName = facts?.platforms.android?.packageName;
  const verifiedPackageName = packageName?.status === "VERIFIED" ? packageName.value ?? undefined : undefined;

  const authResult = await checkGpcAuth(undefined, serviceAccountPath, verifiedPackageName);
  if (!authResult.authenticated) {
    console.error(`GPC auth verification failed: ${authResult.detail}`);
    console.error("Credential not stored. Fix the issue and try again.");
    return 1;
  }

  // Persist only the file path (never the key contents)
  const existing = await readCredentials();
  await writeCredentials({
    ...existing,
    android: {
      serviceAccountPath,
      lastVerified: new Date().toISOString(),
    },
  });

  console.log("Android authentication configured successfully.");
  console.log(`Service account key path stored (contents are never copied or printed).`);
  return 0;
}
