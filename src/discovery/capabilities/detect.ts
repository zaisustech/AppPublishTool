import { CAPABILITY_REGISTRY, CapabilityDefinition, CapabilityId } from "./registry.js";
import { SourceFile } from "./sourceScanner.js";
import { Evidence } from "../../shared/types.js";

export interface CapabilityRecord {
  id: CapabilityId;
  label: string;
  installed: boolean;
  imported: boolean;
  configured: boolean;
  used: boolean;
  evidence: Evidence[];
}

export interface CapabilityDetectionInputs {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  sourceFiles: SourceFile[];
  /** Plugin names/tuples from the resolved Expo config's `plugins` array, if any. */
  expoPlugins?: unknown[];
  iosInfoPlistRaw?: string;
  androidManifestRaw?: string;
}

function expoPluginNames(plugins: unknown[] | undefined): string[] {
  if (!plugins) return [];
  return plugins.map((p) => (Array.isArray(p) ? String(p[0]) : String(p)));
}

function detectOne(
  def: CapabilityDefinition,
  inputs: CapabilityDetectionInputs
): CapabilityRecord {
  const evidence: Evidence[] = [];
  const allDeps = { ...inputs.dependencies, ...inputs.devDependencies };

  const installedPackage = def.packageNames.find((name) => allDeps[name] !== undefined);
  const installed = installedPackage !== undefined;
  if (installed) {
    evidence.push({ source: "package-manifest", detail: `dependency "${installedPackage}" installed` });
  }

  let imported = false;
  for (const file of inputs.sourceFiles) {
    if (def.importPatterns.some((pattern) => pattern.test(file.content))) {
      imported = true;
      evidence.push({ source: "source-code", detail: `import matched in ${file.path}` });
      break;
    }
  }

  let used = false;
  for (const file of inputs.sourceFiles) {
    if (def.usagePatterns.some((pattern) => pattern.test(file.content))) {
      used = true;
      evidence.push({ source: "source-code", detail: `call-site matched in ${file.path}` });
      break;
    }
  }

  let configured = false;
  const pluginNames = expoPluginNames(inputs.expoPlugins);
  const matchedPlugin = def.expoPlugins?.find((name) => pluginNames.includes(name));
  if (matchedPlugin) {
    configured = true;
    evidence.push({ source: "resolved-expo-config", detail: `plugin "${matchedPlugin}" configured` });
  }
  if (!configured && def.iosPermissionKeys && inputs.iosInfoPlistRaw) {
    const matchedKey = def.iosPermissionKeys.find((key) => inputs.iosInfoPlistRaw!.includes(key));
    if (matchedKey) {
      configured = true;
      evidence.push({ source: "native-config", detail: `Info.plist key "${matchedKey}" present` });
    }
  }
  if (!configured && def.androidPermissions && inputs.androidManifestRaw) {
    const matchedPermission = def.androidPermissions.find((perm) =>
      inputs.androidManifestRaw!.includes(perm)
    );
    if (matchedPermission) {
      configured = true;
      evidence.push({ source: "native-config", detail: `AndroidManifest permission "${matchedPermission}" present` });
    }
  }

  return {
    id: def.id,
    label: def.label,
    installed,
    imported,
    configured,
    used,
    evidence,
  };
}

/**
 * Detects evidence for every capability in the registry, distinguishing
 * installed vs. imported vs. configured vs. actually-used. Never rounds a
 * weaker evidence level up to a stronger one.
 */
export function detectCapabilities(inputs: CapabilityDetectionInputs): CapabilityRecord[] {
  return CAPABILITY_REGISTRY.map((def) => detectOne(def, inputs));
}
