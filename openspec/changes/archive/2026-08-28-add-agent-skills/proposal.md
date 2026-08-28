## Why

Phases 0–4 gave Zapp real, working commands for discovery, identity, build/submit, and store metadata on both platforms — but nothing yet guides the AI on *how* to use them well: when static discovery isn't enough to trust the facts it produced, or how to write store listing copy that actually fits what `zapp metadata plan` will validate. `skills/store-screenshots/SKILL.md` already proves the pattern works (it's the reason screenshot copy is grounded and store-compliant rather than generic). This change extends that same pattern to the two other PRD-named skills that are now unblocked: App Analysis and Store Content.

## What Changes

- Add `skills/app-analysis/SKILL.md`: guides deeper, AI-driven analysis (reading actual source code, comparing it against any PRD/README present) specifically for the case `zapp discover`'s deterministic scanner can't resolve on its own — when `.publisher/app-facts.json`'s `analysis.understandingScore` falls in PRD section 13's "70–84: more analysis" or "below 70: missing information" bands. Its output is additional facts written directly into the same `.publisher/app-facts.json`, using the existing `Fact<T>`/`Evidence` schema (`src/shared/types.ts`) and only the evidence sources that schema already defines (`source-code`, `prd`, `readme`, `other-docs`) — no new file, no new CLI command.
- Add `skills/store-content/SKILL.md`: guides generating title/subtitle/description/keywords/release-notes/screenshot-copy content for both platforms' real local metadata files — iOS's `store/ios/metadata/<locale>/{app-info.json,version-info.json}` (per `schemas/app-info.schema.json`/`schemas/version-info.schema.json`) and Android's `store/android/metadata/<package>/listings/<locale>/{title.txt,short_description.txt,full_description.txt,video.txt}` (per `gpc`'s real per-field text-file format) — grounded in `.publisher/app-facts.json` evidence, following the identical "never claim an unevidenced feature" discipline `skills/store-screenshots/SKILL.md` already established for screenshot copy.
- Cross-reference the three skills from each other: `store-content` points to `store-screenshots` for screenshot copy rather than duplicating those rules; both `store-content` and `store-screenshots` point to `app-analysis` as the place richer evidence comes from when `.publisher/app-facts.json` alone isn't enough. Light-touch addition to `skills/store-screenshots/SKILL.md` only (a cross-reference, not a rewrite).
- No new CLI commands, no new adapters, no new external tool research — this is guidance authorship on top of already-implemented, already-verified capabilities from Phases 0–4.

## Capabilities

### New Capabilities
- `skills/app-analysis`: the conformance requirements the App Analysis Skill's guidance must satisfy — writing only to the existing `.publisher/app-facts.json` schema, using only defined evidence sources, never asserting `VERIFIED` without a real source-code/doc citation.
- `skills/store-content`: the conformance requirements the Store Content Skill's guidance must satisfy — generated content must fit each platform's real, already-defined local file schema, and every claim must be evidence-grounded the same way screenshot copy already is.

### Modified Capabilities
(none — `skills/store-screenshots` predates formal OpenSpec tracking in this project and has no existing capability spec to modify; this change only adds a cross-reference to its `SKILL.md` file, not a behavior change worth a delta)

## Impact

- New: `skills/app-analysis/SKILL.md` (plus the matching `.claude/skills/app-analysis` symlink, per the existing `store-screenshots` convention), `skills/store-content/SKILL.md` (plus its symlink).
- Modified: `skills/store-screenshots/SKILL.md` (cross-reference addition only).
- No `src/` changes, no new tests — nothing in this change alters what the `zapp` CLI itself does or validates; it only guides how an AI agent uses commands that already exist.
