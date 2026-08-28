## Context

See `proposal.md` - Why for motivation. Unlike every prior change in this project, there is no external tool to verify and no adapter code to write — the "system" being specified here is the AI agent's own behavior when following these skill files, and the specs above capture the checkable claims about that behavior (schema conformance, evidence discipline) rather than testable TypeScript behavior. `skills/store-screenshots/SKILL.md` is the working precedent for structure: frontmatter (`name`, `description`, `compatibility`), hard rules up top, then a numbered workflow referencing real commands and real file paths.

## Goals / Non-Goals

**Goals:**
- Give the AI concrete, schema-accurate guidance for the two skills PRD section 9 names that don't exist yet.
- Keep both skills anchored to real, already-implemented Zapp state (`.publisher/app-facts.json`'s real shape, the real `store/{ios,android}/metadata/` file formats) rather than generic advice.
- Cross-reference rather than duplicate — `store-content` and `store-screenshots` share the "grounded in evidence" discipline; state it once, point to it from the other.

**Non-Goals:**
- A `zapp analyze` CLI command — PRD section 11 names it, but no skill in this project has needed a dedicated command of its own (`store-screenshots` drives existing commands), and adding one is unscoped code work this change doesn't require. If a future need for one becomes concrete, that's a separate change.
- Rewriting `skills/store-screenshots/SKILL.md` — it already works; this change only adds cross-references to the two new skills.
- Any change to `.publisher/app-facts.json`'s schema itself — App Analysis Skill writes into the existing shape, it doesn't extend it.

## Decisions

- **App Analysis Skill edits `.publisher/app-facts.json` directly rather than through a new command.** The file is already the single source of truth every other command reads, it's plain JSON with a well-defined `Fact<T>`/`Evidence` shape (`src/shared/types.ts`), and `store-screenshots` already establishes the precedent of a skill directly reading/writing Zapp's JSON state rather than requiring a dedicated CLI round-trip for everything. Alternative considered: add `zapp analyze` as a thin command that merges AI-supplied facts with validation — rejected as unnecessary scope for this change; the file format already supports direct editing safely (schema-validated, single source of truth), and no existing command does more than discovery/doctor already do with it.
- **Both new skills are gated on real state, not run unconditionally.** App Analysis triggers specifically on the PRD's own understanding-score thresholds (section 13) rather than "always analyze deeper" — matching how the PRD's own workflow diagram (section 14: `CHECK_UNDERSTANDING → insufficient → AGENT_ANALYSIS`) frames it as a conditional branch, not a blanket step.
- **Store Content Skill documents both platforms' real schemas inline** (the iOS JSON schema field names, the Android per-field `.txt` layout) rather than only linking to `schemas/*.schema.json` and `openspec/specs/integrations/gpc-metadata/spec.md` — an AI following the skill needs the concrete shape in front of it to write correct content the first time, the same way `store-screenshots` inlines the manifest JSON shape rather than only citing `schemas/screenshot-manifest.schema.json`.
- **No spec-skip for this change.** Both skills make real, checkable claims (schema conformance, evidence discipline) even though nothing automatically tests an LLM's behavior — the same category of claim `store-screenshots`' hard rules already make informally. Capturing them as specs keeps this change consistent with every other change in the project rather than treating "it's a skill" as an exemption from stating what it actually guarantees.

## Risks / Trade-offs

- [A skill file can't be unit-tested the way TypeScript can — conformance to these specs depends on the AI actually following the guidance, not a build-time or run-time check] → Accepted; this is inherent to how skills work in this project (`store-screenshots` has the same property) — the specs exist to make the guarantee explicit and reviewable, not to be mechanically enforced the way `zapp metadata plan`'s schema validation is.
- [Duplicating the real schema details inline in `store-content/SKILL.md` means a future schema change (e.g. a new App Info Localization field) requires updating the skill file too, or it goes stale] → Accepted as the same trade-off `store-screenshots/SKILL.md` already makes with the manifest schema; keeping the concrete shape in the skill is worth more to an AI following it in the moment than a pure cross-reference would be, and schema changes are already rare, deliberate, verified events in this project (each one required real external-tool research).

## Migration Plan

Purely additive — two new skill files, one cross-reference addition to an existing file. Nothing else in the project changes behavior.
