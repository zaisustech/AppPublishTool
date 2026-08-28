## Why

`add-store-connectivity-planning` (Phase 1) gave Zapp a read-only view of ASC state but no way to act on it — and, while investigating the real `asc` CLI for this change, it turned out Phase 1's iOS decision logic has a bug: it reports `CREATE` for a missing App Store Connect app record, but creating an app record is only possible through Apple's private "iris" cookie-session API (`asc iris apps create`), not the standard API-key auth Zapp already uses — the same automation gap Android already has for the identical reason. Meanwhile, an ASC **bundle ID** (a separate, Identifiers & Profiles-level resource, not the app listing itself) genuinely is creatable via the standard API key (`asc bundle-ids create`). This change fixes the app-record decision to `BLOCK` (matching Android), adds real bundle-ID `CHECK → REUSE | CREATE` handling, and introduces `zapp apply` — Zapp's first command that actually performs a mutation, gated behind `--confirm` per the PRD's `discover → plan → explicit apply` safety rule (section 17).

## What Changes

- **BREAKING (behavior correction)**: `zapp plan`'s iOS decision no longer reports `CREATE` when no ASC app record exists for a verified bundle identifier. It now reports `BLOCK`, naming the manual App Store Connect step required — identical treatment to the existing Android behavior, and for the identical underlying reason (the specialist tool's automatable, standard-auth surface doesn't cover this resource).
- Add ASC bundle-ID support to `src/integrations/asc/`: a read-only `checkBundleId(identifier, factStatus)` (wraps `asc bundle-ids list --identifier <id>`, refuses unless the identity fact is `VERIFIED`, same pattern as the existing app-record lookup) and a new, first-of-its-kind **mutating** `createBundleId(identifier, name)` (wraps `asc bundle-ids create --name <name> --identifier <id> --platform ios`).
- Extend `zapp plan`'s iOS report with a second, independent decision for the bundle-ID resource (`REUSE` if it already exists, `CREATE` if it doesn't) alongside the existing (now `BLOCK`-capable) app-record decision — a platform's plan can report two different ASC-resource outcomes at once.
- Add `zapp apply`: re-evaluates the same `CHECK` model `zapp plan` reports (reusing `src/plan/index.ts`'s evaluation, not duplicating it), and for any decision that resolved to `CREATE` — in this change's scope, only the bundle-ID decision, since app-record creation is `BLOCK`-only — performs that creation, but only when invoked with `--confirm`. Without `--confirm`, `zapp apply` behaves exactly like `zapp plan`: it reports what it would do without doing it.
- Out of scope (later changes): app-record creation automation (would require iris/cookie auth — explicitly rejected), metadata, categories, content rights, age rating, privacy declarations, review information, screenshot upload, EAS build, EAS submit, status tracking (the rest of FR-4).

## Capabilities

### New Capabilities
- `apply`: the `zapp apply` command — re-evaluates `store-resource-planning`'s CHECK model and executes `CREATE` decisions, gated behind an explicit `--confirm` flag; without it, behaves as a dry run identical to `zapp plan`.

### Modified Capabilities
- `store-resource-planning`: fixes the iOS app-record decision from `CREATE` to `BLOCK` (bundle-identifier-not-found case), and adds a second, independent bundle-ID `CHECK → REUSE | CREATE` decision to the iOS platform report.
- `integrations/asc`: adds a read-only `checkBundleId` lookup and a new **mutating** `createBundleId` operation — the first mutating operation this capability exposes; the capability's existing "read-only App Store Connect connectivity" framing no longer describes the whole capability, so its `## Purpose` in the main spec is updated directly (not via this delta) to reflect that.

## Impact

- Modified: `src/plan/index.ts` (`evaluateIosPlatform`'s app-record `CREATE`→`BLOCK` fix; add bundle-ID decision), `src/integrations/asc/` (new `bundleIds.ts` module with `checkBundleId`/`createBundleId`), `src/cli/commands/plan.ts` (render the new bundle-ID decision line).
- New: `src/cli/commands/apply.ts`, `src/apply/` (or reuses `src/plan/` — decided in design.md), new `zapp apply` CLI command with `--confirm`.
- Tests: `tests/plan/plan.test.ts`'s existing "reports CREATE when ASC app does not exist" test is now incorrect per the behavior fix and must be rewritten to expect `BLOCK`.
- Depends on `add-store-connectivity-planning`'s ASC adapter, credential store, and `zapp plan` — this change extends rather than replaces them.
- This is the first change in the project where a Zapp command can mutate a real external resource (an ASC bundle ID). Every other command remains read-only.
