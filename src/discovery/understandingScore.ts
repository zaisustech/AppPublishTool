import { CapabilityRecord } from "./capabilities/detect.js";
import { Fact } from "../shared/types.js";

export interface UnderstandingScoreInputs {
  hasDocs: boolean;
  capabilities: CapabilityRecord[];
  hadPermissionSignals: boolean;
  packageJsonPresent: boolean;
  platformIdentityFacts: Fact<string>[];
  conflictCount: number;
  easJsonPresent: boolean;
}

/**
 * Computes an informational understanding score (PRD section 13). This score is
 * always informational: it must never override a hard blocker (see doctor.ts),
 * it only summarizes how much of the project Zapp was able to verify.
 */
export function computeUnderstandingScore(inputs: UnderstandingScoreInputs): number {
  const corePurpose = inputs.hasDocs ? 15 : 0;
  const featuresVerified = inputs.capabilities.length > 0 ? 20 : 0;

  let platformsVerified = 15;
  if (inputs.platformIdentityFacts.length > 0) {
    const verifiedCount = inputs.platformIdentityFacts.filter((f) => f.status === "VERIFIED").length;
    platformsVerified = Math.round((15 * verifiedCount) / inputs.platformIdentityFacts.length);
  }

  const permissionsAnalyzed = inputs.hadPermissionSignals ? 15 : 7;
  const dependenciesAnalyzed = inputs.packageJsonPresent ? 15 : 0;
  const prdSourceConsistency = Math.max(0, 10 - inputs.conflictCount * 5);
  const storeRequirementsUnderstood = inputs.easJsonPresent ? 10 : 5;

  return (
    corePurpose +
    featuresVerified +
    platformsVerified +
    permissionsAnalyzed +
    dependenciesAnalyzed +
    prdSourceConsistency +
    storeRequirementsUnderstood
  );
}
