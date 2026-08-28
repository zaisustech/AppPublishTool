## 1. `skills/app-analysis/SKILL.md`

- [x] 1.1 Write frontmatter (`name: app-analysis`, `description`, `compatibility`) matching `skills/store-screenshots/SKILL.md`'s conventions, and verify the description clearly states when to use this skill (understanding score below the PRD's sufficient threshold) so it's discoverable the same way `store-screenshots`' description names its trigger conditions
- [x] 1.2 Write the hard rules section: never mark a fact `VERIFIED` without a real citation; only use the existing `EvidenceSource` values; never invent a new facts file or field, and verify by re-reading `src/shared/types.ts`'s `Fact`/`Evidence`/`EvidenceSource` definitions and confirming every rule matches them exactly
- [x] 1.3 Write the workflow section: check `.publisher/app-facts.json`'s `analysis.understandingScore` against PRD section 13's thresholds, decide whether deeper analysis is warranted, read actual source code and any PRD/README present, and edit `.publisher/app-facts.json` directly with new/updated facts in the existing schema, and verify each step references a real file path or command that actually exists in this codebase
- [x] 1.4 Create the `.claude/skills/app-analysis` symlink pointing to `../../skills/app-analysis`, matching the existing `store-screenshots` symlink exactly, and verify with `ls -la .claude/skills/`

## 2. `skills/store-content/SKILL.md`

- [x] 2.1 Write frontmatter matching the established convention, with a description covering both platforms and all six content types (titles, subtitles/taglines, descriptions, keywords, release notes, screenshot copy)
- [x] 2.2 Write the hard rules section: content must be evidence-grounded (mirroring `store-screenshots` rule 2 exactly, extended to store-listing copy), content must match each platform's real schema exactly, screenshot copy defers to `store-screenshots` rather than restating its rules
- [x] 2.3 Write the iOS content section inlining the real `app-info.json`/`version-info.json` field names (name, subtitle, privacyPolicyUrl, whatsNew, description, keywords, marketingUrl, supportUrl, promotionalText) and known real length constraints, and verify by re-reading `schemas/app-info.schema.json`/`schemas/version-info.schema.json` and confirming every field name matches exactly
- [x] 2.4 Write the Android content section inlining gpc's real per-field `.txt` file layout (`store/android/metadata/<package>/listings/<locale>/{title.txt,short_description.txt,full_description.txt,video.txt}`), and verify by re-reading `openspec/specs/integrations/gpc-metadata/spec.md` and confirming the described layout matches — also independently re-verified the real character limits (30/80/4000) directly against `gpc`'s `internal/metadata/validate.go` source rather than assuming them
- [x] 2.5 Write the workflow section connecting content generation to `zapp metadata plan`/`zapp metadata apply` (the existing commands that validate and push this content), and verify every command referenced actually exists in `src/cli/index.ts`
- [x] 2.6 Create the `.claude/skills/store-content` symlink, matching the existing convention, and verify with `ls -la .claude/skills/`

## 3. Cross-references

- [x] 3.1 Add a cross-reference from `skills/store-content/SKILL.md` to `skills/store-screenshots/SKILL.md` for screenshot copy specifically (already covered by task 2.2 — verify it's an actual reference, not a restatement, by checking the screenshot-copy section contains no independent headline/subheadline rules)
- [x] 3.2 Add a cross-reference from both `skills/store-content/SKILL.md` and `skills/store-screenshots/SKILL.md` to `skills/app-analysis/SKILL.md`, framed as "if `.publisher/app-facts.json`'s evidence isn't enough to write grounded copy, use app-analysis to get more before inventing something," and verify both files contain this reference
- [x] 3.3 Add a cross-reference from `skills/app-analysis/SKILL.md` back to `store-content`/`store-screenshots`, framed as "this is what your evidence feeds into," and verify it's present

## 4. Verification

- [x] 4.1 Re-read all three skill files together and confirm no two of them define conflicting rules for the same output (e.g. two different screenshot-copy rulesets, two different evidence-source conventions) — confirmed: store-content defers entirely to store-screenshots for screenshot copy, and both use the same evidence/capability model
- [x] 4.2 Confirm neither new skill file references a `zapp` command that doesn't exist — cross-checked every `zapp ...` invocation via grep against `src/cli/index.ts`'s actual registered commands; the only "zapp analyze" occurrence is app-analysis's hard rule 4 explicitly stating that command does NOT exist (a guardrail, not an invocation) — correct and intentional, matches design.md's non-goal
- [x] 4.3 Confirm neither new skill file invents a file path, schema field, or evidence-source value not already defined somewhere in the codebase — field names verified against `schemas/app-info.schema.json`/`schemas/version-info.schema.json`, `src/shared/types.ts`'s `Fact`/`Evidence`/`EvidenceSource`, and Android limits verified directly against `gpc`'s real source (not just its spec)
