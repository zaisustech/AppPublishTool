## 1. Fix the iOS app-record decision (Phase 1 bug correction)

- [x] 1.1 Change `src/plan/index.ts`'s `evaluateIosPlatform` so the "app not found" branch returns `action: "BLOCK"` with a detail naming the manual App Store Connect step (mirroring `evaluateAndroidPlatform`'s equivalent branch), instead of `CREATE`, and verify the change compiles with no other call site assuming iOS can resolve to `CREATE` for the app-record decision
- [x] 1.2 Rewrite `tests/plan/plan.test.ts`'s "reports CREATE when ASC app does not exist" test to expect `BLOCK` with a manual-step detail, and verify it passes
- [x] 1.3 Grep the codebase and docs (`example-mock/README.md`, `skills/*`) for any other reference to iOS app-record `CREATE` behavior left over from Phase 1, and verify none remain uncorrected

## 2. ASC bundle-ID adapter (read-only)

- [x] 2.1 Implement `src/integrations/asc/bundleIds.ts` with `checkBundleId(identifier, factStatus, executor?)` wrapping `asc bundle-ids list --identifier <id> --platform ios`, refusing (no `asc` call) when `factStatus !== "VERIFIED"`, and verify unit tests cover a matching bundle ID found, no match found, and the VERIFIED-refusal case
- [x] 2.2 Export `checkBundleId` from `src/integrations/asc/index.ts` alongside the existing exports

## 3. ASC bundle-ID adapter (mutating)

- [x] 3.1 Implement `createBundleId(identifier, name, executor?)` in `src/integrations/asc/bundleIds.ts` wrapping `asc bundle-ids create --name <name> --identifier <id> --platform ios`, and verify a unit test covers successful creation reporting the created identifier
- [x] 3.2 Implement the internal pre-creation guard: `createBundleId` calls `checkBundleId` first and refuses (without calling `asc bundle-ids create`) if a matching bundle ID is already found, and verify a unit test covers this refusal path with the mocked executor asserting the create command was never invoked
- [x] 3.3 Verify (via a static check over the module's exports, mirroring the existing "no list/enumerate" test pattern from GPC) that `createBundleId` is never imported by `src/doctor/index.ts` or `src/plan/index.ts` — only by the new `apply` module from section 5

## 4. `zapp plan` reports the bundle-ID decision

- [x] 4.1 Add an optional `bundleId?: { action: "REUSE" | "CREATE"; detail: string }` field to `PlatformPlan` in `src/plan/index.ts`, populated for iOS via `checkBundleId`, and verify a fixture with an existing bundle ID reports `bundleId.action === "REUSE"`
- [x] 4.2 Verify a fixture with no existing bundle ID reports `bundleId.action === "CREATE"`, independently of whatever the app-record `action` resolves to
- [x] 4.3 Verify a fixture where the bundle ID exists but the app record does not shows `bundleId.action === "REUSE"` and `action === "BLOCK"` simultaneously (the two-decisions-can-differ scenario)
- [x] 4.4 Update `src/cli/commands/plan.ts` to print the bundle-ID decision as a second line under the iOS platform entry, and verify the CLI output shows both decisions clearly labeled

## 5. `zapp apply` command

- [x] 5.1 Implement `src/apply/index.ts` calling `runPlan()` from `src/plan/index.ts` (no duplicated CHECK logic) and, per platform, executing `createBundleId` for any `bundleId.action === "CREATE"` only when `confirm: true` is passed, and verify a fixture with `confirm: false` performs zero adapter calls beyond what `runPlan` itself makes
- [x] 5.2 Verify a fixture with `confirm: true` and a `CREATE`-able bundle-ID decision calls `createBundleId` exactly once with the identifier and `AppFacts.project.name`
- [x] 5.3 Verify a fixture with `confirm: true` and an app-record `BLOCK` decision never calls any ASC creation operation for that decision
- [x] 5.4 Verify a fixture with `confirm: true` and only `REUSE`/`BLOCK` decisions across both platforms performs zero mutating calls
- [x] 5.5 Add `src/cli/commands/apply.ts` and wire `zapp apply [--confirm]` into `src/cli/index.ts`, and verify `--confirm`'s absence behaves identically to `zapp plan`'s output for the same project state
- [x] 5.6 Verify `zapp apply --confirm`'s console output marks an actually-executed `CREATE` (e.g. `[created]`) distinctly from a reported-only `REUSE`/`BLOCK`/dry-run `CREATE` line

## 6. End-to-end verification

- [x] 6.1 Run `zapp plan` end-to-end against a real project with an already-registered bundle ID and no ASC app record, and confirm the output shows `REUSE` for the bundle ID and `BLOCK` (manual step) for the app record
- [x] 6.2 Run `zapp apply` (no `--confirm`) against the same project and confirm it reports identically to `zapp plan` with zero mutating calls
- [x] 6.3 Confirm no test or manual run in this change ever calls `asc iris apps create`, `asc apps create`, or otherwise attempts ASC app-record creation
