/**
 * Fact-state model shared by every discovery inspector, capability detector,
 * and the doctor command. See PRD section 7 ("Canonical App Facts").
 */
export type FactStatus =
  | "VERIFIED"
  | "INFERRED"
  | "UNKNOWN"
  | "CONFLICTED"
  | "NEEDS_USER_INPUT";

/** Identifies where a piece of evidence came from, used for source-of-truth precedence. */
export type EvidenceSource =
  | "resolved-expo-config"
  | "source-code"
  | "package-manifest"
  | "native-config"
  | "eas-config"
  | "git-history"
  | "prd"
  | "readme"
  | "other-docs"
  | "user-assumption";

/** Precedence order, highest first. Earlier entries win when facts conflict. */
export const SOURCE_PRECEDENCE: EvidenceSource[] = [
  "resolved-expo-config",
  "source-code",
  "package-manifest",
  "native-config",
  "eas-config",
  "git-history",
  "prd",
  "readme",
  "other-docs",
  "user-assumption",
];

export interface Evidence {
  source: EvidenceSource;
  /** Human-readable pointer to what produced this evidence, e.g. a file path or command. */
  detail: string;
}

export interface Fact<T> {
  value: T | null;
  status: FactStatus;
  evidence: Evidence[];
}

/** A single candidate value observed from one source, before conflict resolution. */
export interface Candidate<T> {
  value: T;
  source: EvidenceSource;
  detail: string;
  /** Whether this source, on its own, counts as a verified assertion or merely an inference. */
  confidence: "verified" | "inferred";
}
