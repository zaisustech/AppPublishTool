import { describe, it, expect } from "vitest";
import { resolveFact } from "../../src/discovery/sourceOfTruth.js";
import { Candidate } from "../../src/shared/types.js";

describe("resolveFact", () => {
  it("returns UNKNOWN with no evidence when there are no candidates", () => {
    const fact = resolveFact([]);
    expect(fact.status).toBe("UNKNOWN");
    expect(fact.value).toBeNull();
    expect(fact.evidence).toEqual([]);
  });

  it("returns VERIFIED for a single verified candidate", () => {
    const candidates: Candidate<string>[] = [
      { value: "com.example.app", source: "resolved-expo-config", detail: "resolved expo config", confidence: "verified" },
    ];
    const fact = resolveFact(candidates);
    expect(fact.status).toBe("VERIFIED");
    expect(fact.value).toBe("com.example.app");
  });

  it("returns INFERRED for a single inferred candidate", () => {
    const candidates: Candidate<string>[] = [
      { value: "maybe-a-name", source: "readme", detail: "mentioned in README", confidence: "inferred" },
    ];
    const fact = resolveFact(candidates);
    expect(fact.status).toBe("INFERRED");
  });

  it("returns CONFLICTED and keeps all evidence when candidates disagree, preferring the highest-precedence value", () => {
    const candidates: Candidate<boolean>[] = [
      { value: false, source: "readme", detail: "README says no analytics", confidence: "inferred" },
      { value: true, source: "source-code", detail: "analytics SDK imported and used", confidence: "verified" },
    ];
    const fact = resolveFact(candidates);
    expect(fact.status).toBe("CONFLICTED");
    // source-code outranks readme in the precedence order, so its value wins.
    expect(fact.value).toBe(true);
    expect(fact.evidence).toHaveLength(2);
  });

  it("prefers resolved-expo-config over every other source when they agree in status derivation", () => {
    const candidates: Candidate<string>[] = [
      { value: "com.example.app", source: "package-manifest", detail: "package.json name", confidence: "inferred" },
      { value: "com.example.other", source: "resolved-expo-config", detail: "resolved expo config", confidence: "verified" },
    ];
    const fact = resolveFact(candidates);
    expect(fact.status).toBe("CONFLICTED");
    expect(fact.value).toBe("com.example.other");
  });

  // NEEDS_USER_INPUT is applied by callers (e.g. identity resolution) on top of an
  // UNKNOWN fact for a required, enabled-platform value — see discover.test.ts.
});
