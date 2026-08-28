## 1. GPC metadata adapter

- [x] 1.1 Implement `src/integrations/gpc/metadata.ts`'s `validateMetadataTree(packageName, dir, executor?)` wrapping `gpc metadata validate --app <pkg> --dir <dir> --output json`, parsing the response as gpc's real bare value (an array of issues, NOT unwrapped from any `.data` envelope), and verify a unit test covers a fixture with zero issues and one with issues, asserting the parser does not attempt `.data` access
- [x] 1.2 Implement `pushMetadataTree(packageName, dir, executor?)` wrapping `gpc metadata push --app <pkg> --dir <dir> --confirm --output json`, and verify a unit test covers a successful push response and a rejected one (e.g. validation failure surfaced by gpc itself)
- [x] 1.3 Verify (via inspecting the module's exports, mirroring the existing "no enumeration" test pattern from `src/integrations/gpc/apps.ts`) that no code path in this module can call `gpc metadata push` without the `--confirm` flag present in the invoked args
- [x] 1.4 Verify neither function assumes a `{data: [...]}` envelope anywhere — grep the module for `.data` access on a parsed gpc response and confirm none exists (the asc-metadata module's `unwrapAscList`/`unwrapAscSingle` pattern must NOT be reused here)

## 2. Extend `zapp metadata plan` for Android

- [x] 2.1 In `src/metadata/plan.ts`, detect Android's local tree via `.publisher/app-facts.json`'s verified `android.package` and `store/android/metadata/<package>/` existing, and verify a fixture with no such directory reports nothing for Android without erroring
- [x] 2.2 Call `validateMetadataTree` when the directory exists and fold its issues into the same `MetadataPlanResult` shape (extend the result type with an Android section), and verify a fixture with real validation issues surfaces them in the plan report
- [x] 2.3 Verify `zapp metadata plan` makes no `gpc` call other than `metadata validate` for the Android portion — no `metadata push`, no `listings update`, no `apps details`

## 3. Extend `zapp metadata apply` for Android

- [x] 3.1 In `src/metadata/apply.ts`, implement the without-`--confirm` path: run the same `validateMetadataTree` call as `plan` and report identically, and verify a fixture confirms zero `gpc metadata push` calls
- [x] 3.2 Implement the `--confirm` path: call `pushMetadataTree` when Android's local tree exists and validation passed, and verify a fixture confirms the push call includes `--confirm` and the correct `--app`/`--dir`
- [x] 3.3 Verify a fixture where Android validation fails blocks only the Android `push` call (never attempted) while iOS's portion of the same `apply --confirm` run proceeds independently, mirroring the existing per-platform independence already established for iOS's Version-Localization-vs-editable-version blocking
- [x] 3.4 Verify the `executed`/result reporting distinguishes Android's outcome from iOS's clearly, reusing the existing `success`/`detail` structured-reporting convention (not a fragile string-match) established when the iOS apply bugs were fixed

## 4. CLI output

- [x] 4.1 Update `src/cli/commands/metadata.ts` to print Android's plan/apply results alongside iOS's when Android is enabled, clearly labeled by platform, and verify a fixture run with both platforms enabled shows both sections
- [x] 4.2 Verify a project with only Android enabled (no iOS) shows only Android's section, and vice versa

## 5. End-to-end verification

- [x] 5.1 Run `zapp metadata plan` against a real project with a `store/android/metadata/<package>/listings/en-US/title.txt` fixture and confirm `gpc metadata validate`'s real output is reflected (requires `gpc` installed; otherwise document in the summary that this step was skipped and why)
- [x] 5.2 Confirm no test or manual run in this change ever calls `gpc metadata pull`, `gpc images`, `gpc tracks`, `gpc releases`, or any command related to content rating/Data Safety/ads declaration/app access (none exist, but assert no such call is attempted)
- [x] 5.3 Confirm `zapp metadata plan`/`zapp metadata apply` (without `--confirm`) never write to `store/android/metadata/` themselves
