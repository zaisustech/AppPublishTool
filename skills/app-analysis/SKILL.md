---
name: app-analysis
description: Do deeper, AI-driven analysis of an Expo/React Native app's actual source code and any PRD/README when zapp discover's deterministic scan alone isn't enough to trust the resulting facts — and record the result as real evidence in .publisher/app-facts.json. Use when .publisher/app-facts.json's analysis.understandingScore is below ~85, when a fact is UNKNOWN/CONFLICTED/NEEDS_USER_INPUT and more digging could resolve it, or when the user asks "how well does Zapp understand this app" or similar.
compatibility: Requires `.publisher/app-facts.json` to exist (run `zapp discover` first if it doesn't), in the target Expo/React Native project's root.
---

You (Claude) do the analysis a static scanner can't: reading actual source code and comparing it against any PRD/README the project has, then recording what you find as real evidence in the same facts file every other Zapp command already trusts. You never guess, and you never treat a plausible-sounding belief as verified just because it sounds right.

## Hard rules (do not violate these)

1. **Only write into `.publisher/app-facts.json`, in its existing shape.** Every fact is `{ value, status, evidence: [{ source, detail }] }` (see `src/shared/types.ts`'s `Fact`/`Evidence` types). Never invent a new field, a new file, or a shape that doesn't match this.
2. **Only use evidence sources this schema already defines**: `resolved-expo-config`, `source-code`, `package-manifest`, `native-config`, `eas-config`, `git-history`, `prd`, `readme`, `other-docs`, `user-assumption`. Reading actual application code is `source-code`; a project's PRD document is `prd`; its README is `readme`. Never invent a new source value.
3. **Never mark a fact `VERIFIED` without a real citation.** `evidence[].detail` must name the specific file(s), line(s), or passage you actually read — not a paraphrase of what you assume is there. If you can't point to something concrete, the fact's `status` is `INFERRED` (a reasonable but not fully certain conclusion) or `NEEDS_USER_INPUT` (you genuinely don't know and the user has to say), never `VERIFIED`.
4. **This skill invokes no command that doesn't exist.** The only Zapp commands relevant here are `zapp discover` (produces the facts file this skill reads and augments) and `zapp doctor` (surfaces the understanding score alongside other readiness checks). There is no `zapp analyze` command — you edit `.publisher/app-facts.json` directly with a normal file edit, the same way you'd edit any other JSON file in the project.

## When to use this skill

Deeper analysis is conditional, not a default step. Check `.publisher/app-facts.json`'s `analysis.understandingScore` against the PRD's own thresholds (Zapp-PRDv2.md section 13):

| Score | Meaning | Action |
|---|---|---|
| 90–100 | high confidence | No deeper analysis needed |
| 85–89 | sufficient, normal validation | No deeper analysis needed |
| 70–84 | more analysis warranted | Use this skill |
| below 70 | missing information | Use this skill |

Also use it — regardless of the numeric score — when a specific fact you need is `UNKNOWN`, `CONFLICTED`, or `NEEDS_USER_INPUT` and you have a real way to resolve it by reading more (source code, PRD, README), rather than asking the user something you could have found yourself.

If the score is already 90+ and nothing is flagged as unresolved, don't do this — running deeper analysis unconditionally wastes effort and risks manufacturing evidence for facts that were already solid.

## Workflow

### 1. Read the current facts
```bash
zapp discover   # if .publisher/app-facts.json doesn't exist yet
```
Read `.publisher/app-facts.json`. Note the `analysis.understandingScore`, and scan every `platforms.*`, `capabilities[]`, and top-level fact for `status` values of `UNKNOWN`, `CONFLICTED`, or `NEEDS_USER_INPUT` — these are your worklist.

### 2. Read the actual source
For each gap, go read the real thing:
- **Core purpose / what the app does**: read the entry point, main navigation/screen structure, and any PRD or README at the project root.
- **A specific capability's real usage**: read the source files that import the relevant package (already partially identified by `zapp discover`'s capability detection — `capabilities[].evidence` names files worth starting from) to confirm it's actually called, not just installed.
- **PRD/source consistency**: if a PRD or README makes a claim, check whether the source code actually backs it up. A mismatch is real, useful evidence — record it as a `CONFLICTED` fact with both sides cited, don't silently pick one.

Don't stop at the first file that seems to confirm your assumption — read enough to actually be sure, and don't extrapolate past what you actually read.

### 3. Record what you found
Edit `.publisher/app-facts.json` directly. For each fact you can now resolve:
```json
{
  "value": "the resolved value",
  "status": "VERIFIED",
  "evidence": [
    { "source": "source-code", "detail": "src/screens/CameraScreen.tsx:42 — calls Camera.takePictureAsync()" }
  ]
}
```
For something you looked into but still can't resolve, leave it `UNKNOWN` or set `NEEDS_USER_INPUT` with a `detail` explaining specifically what's missing (e.g. "no PRD or README found; app purpose not stated anywhere in source comments either") — that's a legitimate, useful outcome, not a failure to paper over.

If a PRD/README claim conflicts with what the source actually does, record it as `CONFLICTED` (per the schema's existing `conflicts[]` array) with both the doc's claim and the source's actual behavior cited — never let documentation silently override contradictory source evidence (Zapp-PRDv2.md section 6).

### 4. Re-check the score
Run `zapp discover` again (or `zapp doctor`) to see the updated `analysis.understandingScore` reflecting your added evidence, and confirm the specific facts you targeted moved to a resolved status.

## Where this feeds into

The evidence you add here is exactly what `skills/store-content` and `skills/store-screenshots` are allowed to draw on when writing store copy — they can only claim what's evidenced in `.publisher/app-facts.json`. If either of those skills can't ground a piece of copy in real evidence, that's a signal to come back here and dig deeper, not to write the copy anyway.
