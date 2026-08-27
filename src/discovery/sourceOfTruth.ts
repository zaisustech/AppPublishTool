import { Candidate, Evidence, Fact, SOURCE_PRECEDENCE } from "../shared/types.js";

function precedenceIndex(source: Evidence["source"]): number {
  const index = SOURCE_PRECEDENCE.indexOf(source);
  return index === -1 ? SOURCE_PRECEDENCE.length : index;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Resolves a fact from candidate observations using the project's source-of-truth
 * precedence (resolved Expo config > source code > manifests > native config >
 * EAS config > Git history > PRD > README > other docs > user assumptions).
 *
 * Agreeing candidates combine their evidence into a single VERIFIED/INFERRED fact.
 * Disagreeing candidates produce a CONFLICTED fact that keeps every candidate's
 * evidence and prefers the highest-precedence value, so documentation can never
 * silently override contradictory source evidence.
 */
export function resolveFact<T>(candidates: Candidate<T>[]): Fact<T> {
  if (candidates.length === 0) {
    return { value: null, status: "UNKNOWN", evidence: [] };
  }

  const sorted = [...candidates].sort(
    (a, b) => precedenceIndex(a.source) - precedenceIndex(b.source)
  );

  const distinctValues = sorted.filter(
    (c, i) => sorted.findIndex((other) => sameValue(other.value, c.value)) === i
  );

  const evidence: Evidence[] = sorted.map((c) => ({ source: c.source, detail: c.detail }));

  if (distinctValues.length > 1) {
    return {
      value: sorted[0].value,
      status: "CONFLICTED",
      evidence,
    };
  }

  const top = sorted[0];
  return {
    value: top.value,
    status: top.confidence === "verified" ? "VERIFIED" : "INFERRED",
    evidence,
  };
}
