## Context

See `proposal.md` - Why for motivation. This is the first change in the project: there is no existing `src/` yet, so this design also establishes the initial module layout that later changes (iOS/Android publishing, screenshots, EAS orchestration) will build on top of, per `Zapp-PRDv2.md` section 12.

## Goals / Non-Goals

**Goals:**
- Produce a single, evidence-backed `.publisher/app-facts.json` that every later workflow can trust without re-deriving facts.
- Make "we don't know" a first-class, expected outcome (`UNKNOWN`/`NEEDS_USER_INPUT`) rather than a failure mode to be worked around.
- Keep discovery, capability detection, the store-resource model, and doctor fully local/read-only — no store or EAS mutation happens in this change.

**Non-Goals:**
- Implementing the iOS or Android publishing workflows themselves (FR-4/FR-5) — this change only produces the facts and resource model they will consume.
- Implementing real ASC/GPC/EAS API clients — `doctor` only checks local tool/auth availability, it does not perform authenticated store queries.
- Screenshot capture/planning/rendering (FR-8–FR-11) or the skill suite (section 9).

## Decisions

- **Expo config resolution via CLI, not static parse.** Call `npx expo config --type public --json` and parse its output rather than hand-parsing `app.json`/`app.config.js`/`app.config.ts`, because `app.config.js`/`.ts` can contain arbitrary logic that only Expo's own resolver evaluates correctly. Alternative considered: statically parse `app.json` only — rejected because it silently produces wrong/incomplete identity on any project using `app.config.js`/`.ts`, which directly violates the "never guess identity" principle.
- **Facts are a flat, versioned JSON document (`.publisher/app-facts.json`), not a database.** Local-first CLI, single-project scope, and the PRD's own example schema (section 7) already specifies this shape. `schemaVersion` allows later changes to evolve the shape without breaking older runs.
- **Capability detection is dependency/AST-evidence based, not runtime-based.** Detect installed/imported/configured/used via static inspection of `package.json`, source imports, and native config files. Alternative considered: runtime instrumentation (actually launching the app) — rejected for this change as far higher complexity/fragility for a foundation-layer command; static evidence is sufficient to distinguish the four levels required by the spec, and is consistent with `doctor`/`discover` being fast, side-effect-free commands.
- **Store-resource model is populated but not queried remotely in this change.** The `CHECK -> REUSE | CREATE | UPDATE | BLOCK` model's data structure and its `BLOCK`-on-invalid-identity behavior are implemented now; the "query remote store" step is stubbed to return "not yet checked" until a later change wires in ASC/GPC clients. This lets the model's shape and blocking behavior be locked in and reused by iOS/Android changes without coupling this change to remote credentials.
- **`doctor` reuses discovery's evidence model for its checks** rather than inventing a separate pass/fail-only format, so a hard blocker found by `doctor` (e.g. missing bundle identifier) is the same fact record `discover` would report, keeping the two commands consistent.
- **Initial module layout**: `src/discovery/` (project/source/native/git inspectors + capability scanner), `src/state/` (read/write `.publisher/app-facts.json`), `src/cli/commands/discover.ts` and `src/cli/commands/doctor.ts`, `schemas/app-facts.schema.json` and `schemas/evidence.schema.json` per PRD section 12. Later changes add `src/integrations/{asc,gpc,eas}`, `src/screenshots/*`, and `src/workflow/*` alongside this without restructuring it.

## Risks / Trade-offs

- [Static-only capability detection can miss dynamically/conditionally used capabilities] → Mitigate by always recording the weakest evidence level actually observed (e.g. "imported" but not "used") rather than rounding up, and by preferring `UNKNOWN`/`INFERRED` over asserting `VERIFIED` usage without an actual call site.
- [Expo CLI resolution requires Node/network-free `npx expo` availability, which may not be present in a bare CI container] → `doctor` explicitly checks for this and reports it as an unable-to-run condition (not a silent pass), per the doctor spec's third requirement.
- [Stubbing the remote CHECK step now means the model's "REUSE vs CREATE" decision cannot be fully validated until a later change adds real store clients] → Accepted for this change; the model's local-evidence path (identity resolution, validation, BLOCK-on-invalid) is independently testable, and the remote query is an explicit extension point (a single stubbed function) rather than a design gap.

## Migration Plan

N/A — this is the first implemented change in the project; there is no prior discovery behavior to migrate from or roll back to. `.publisher/` is a new, additive runtime-state directory that does not affect any existing project files.
