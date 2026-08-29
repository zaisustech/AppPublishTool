import { promises as fs } from "node:fs";
import path from "node:path";
import { pullPrivacy, applyPrivacy, publishPrivacy } from "../../integrations/asc/privacy.js";
import { findAscApp } from "../../integrations/asc/apps.js";
import { readAppFacts } from "../../state/appFacts.js";
import { type AscCommandExecutor } from "../../integrations/asc/toolCheck.js";

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function privacyDeclPath(root: string): string {
  return path.join(root, ".publisher", "privacy-declaration.json");
}

/**
 * Default "no data collection" declaration for offline apps.
 */
function noDataCollectionDeclaration(): Record<string, unknown> {
  return {
    appDoesNotCollectData: true,
  };
}

export async function runPrivacyPullCommand(
  cwd: string,
  executor?: AscCommandExecutor
): Promise<number> {
  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const ios = facts.platforms.ios;
  const bundleId = ios?.bundleIdentifier?.value;
  if (!bundleId || !ios) {
    console.error("No iOS bundle identifier found.");
    return 1;
  }

  const appResult = await findAscApp(bundleId, ios.bundleIdentifier.status, executor);
  if (!appResult.found) {
    console.error(`App not found: ${appResult.detail}`);
    return 1;
  }

  console.log(`Pulling privacy declaration for ${appResult.appName}...`);

  const result = await pullPrivacy(appResult.appId!, executor);
  if (result.pulled && result.declaration) {
    const filePath = privacyDeclPath(cwd);
    await writeJson(filePath, result.declaration);
    console.log(`✓ Privacy declaration saved to ${filePath}`);
  } else {
    console.error(`✗ ${result.detail}`);
    return 1;
  }

  return 0;
}

export async function runPrivacyApplyCommand(
  cwd: string,
  confirm: boolean,
  executor?: AscCommandExecutor
): Promise<number> {
  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const ios = facts.platforms.ios;
  const bundleId = ios?.bundleIdentifier?.value;
  if (!bundleId || !ios) {
    console.error("No iOS bundle identifier found.");
    return 1;
  }

  const appResult = await findAscApp(bundleId, ios.bundleIdentifier.status, executor);
  if (!appResult.found) {
    console.error(`App not found: ${appResult.detail}`);
    return 1;
  }

  console.log(`App: ${appResult.appName} (${appResult.appId})`);

  // Check for existing declaration file, or create default "no data collection"
  let declFile = privacyDeclPath(cwd);
  let exists = false;
  try {
    await fs.access(declFile);
    exists = true;
  } catch {
    // File doesn't exist — create default
  }

  if (!exists) {
    console.log("No privacy declaration found. Creating default (no data collection)...");
    await writeJson(declFile, noDataCollectionDeclaration());
    console.log(`✓ Created ${declFile}`);
  }

  if (!confirm) {
    console.log("\n[DRY RUN] Would apply privacy declaration:");
    const decl = await readJson<Record<string, unknown>>(declFile);
    console.log(JSON.stringify(decl, null, 2));
    console.log("\nRun with --confirm to apply.");
    return 0;
  }

  console.log("\nApplying privacy declaration...");
  const result = await applyPrivacy(appResult.appId!, declFile, true, executor);
  if (result.applied) {
    console.log(`✓ ${result.detail}`);
  } else {
    console.error(`✗ ${result.detail}`);
    return 1;
  }

  return 0;
}

export async function runPrivacyPublishCommand(
  cwd: string,
  confirm: boolean,
  executor?: AscCommandExecutor
): Promise<number> {
  const facts = await readAppFacts(cwd);
  if (!facts) {
    console.error("No .publisher/app-facts.json found. Run `zapp discover` first.");
    return 1;
  }

  const ios = facts.platforms.ios;
  const bundleId = ios?.bundleIdentifier?.value;
  if (!bundleId || !ios) {
    console.error("No iOS bundle identifier found.");
    return 1;
  }

  const appResult = await findAscApp(bundleId, ios.bundleIdentifier.status, executor);
  if (!appResult.found) {
    console.error(`App not found: ${appResult.detail}`);
    return 1;
  }

  if (!confirm) {
    console.log("[DRY RUN] Would publish privacy declaration.");
    console.log("Run with --confirm to publish.");
    return 0;
  }

  console.log("Publishing privacy declaration...");
  const result = await publishPrivacy(appResult.appId!, true, executor);
  if (result.published) {
    console.log(`✓ ${result.detail}`);
  } else {
    console.error(`✗ ${result.detail}`);
    return 1;
  }

  return 0;
}
