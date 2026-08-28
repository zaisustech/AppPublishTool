# skills/app-analysis Specification

## Purpose

Defines the conformance requirements an App Analysis Skill's guidance must satisfy: it directs an AI agent to do the deeper, source-and-documentation-grounded analysis `zapp discover`'s deterministic scanner cannot, and to record the result as real evidence in the same canonical facts file every other Zapp command already trusts — never as a separate, competing source of truth.

## Requirements

### Requirement: Deeper analysis is triggered by an insufficient understanding score, not run unconditionally
The skill SHALL direct the AI to perform deeper source/PRD/README analysis specifically when `.publisher/app-facts.json`'s `analysis.understandingScore` falls below the PRD's "sufficient" threshold (PRD section 13: below 90 warrants attention, below 70 is "missing information"), not as a default step run regardless of how much `zapp discover` already resolved.

#### Scenario: High understanding score needs no deeper analysis
- **WHEN** `.publisher/app-facts.json`'s `analysis.understandingScore` is already 90 or above
- **THEN** the skill's guidance does not direct additional source-reading beyond what discovery already produced

#### Scenario: Low understanding score triggers deeper analysis
- **WHEN** `.publisher/app-facts.json`'s `analysis.understandingScore` is below 70
- **THEN** the skill's guidance directs the AI to read actual source code and any available PRD/README before proceeding

### Requirement: New facts use only the existing Fact/Evidence schema
The skill SHALL direct the AI to write any new or updated fact into `.publisher/app-facts.json` using the exact `Fact<T>`/`Evidence` shape already defined in `src/shared/types.ts` (`{ value, status, evidence: [{ source, detail }] }`), and to use only the evidence sources that type already enumerates (`source-code`, `prd`, `readme`, `other-docs`, etc.) — never inventing a new evidence source, a new field, or a separate facts file.

#### Scenario: A fact sourced from reading source code
- **WHEN** the AI determines a fact by reading the application's actual source code
- **THEN** it records that fact's evidence with `source: "source-code"` and a `detail` naming the specific file(s) read

#### Scenario: A fact sourced from the PRD or README
- **WHEN** the AI determines a fact by reading the project's PRD or README
- **THEN** it records that fact's evidence with `source: "prd"` or `source: "readme"` as appropriate, not a generic or invented source value

### Requirement: A fact is never marked VERIFIED without a real citation
The skill SHALL direct the AI to never set a fact's `status` to `VERIFIED` unless its `evidence` array contains at least one real, specific citation (a file path, line reference, or quoted passage) — a plausible-sounding but uncited claim MUST be recorded as `INFERRED` or `NEEDS_USER_INPUT`, never `VERIFIED`.

#### Scenario: Uncited claim is not marked VERIFIED
- **WHEN** the AI forms a belief about the app that it cannot point to a specific source for
- **THEN** the skill's guidance directs it to record that as `INFERRED` or `NEEDS_USER_INPUT`, not `VERIFIED`

### Requirement: This skill never introduces a new CLI command or output file
The skill SHALL operate entirely by directing the AI to read existing Zapp output (`.publisher/app-facts.json`, produced by `zapp discover`) and edit that same file directly — it MUST NOT direct the AI to invoke a command that does not exist, or to write facts anywhere other than the canonical facts file.

#### Scenario: No fabricated command is referenced
- **WHEN** the skill's guidance is inspected
- **THEN** every Zapp command it references is one that actually exists in the CLI (e.g. `zapp discover`, `zapp doctor`) — none are invented for this skill's benefit
