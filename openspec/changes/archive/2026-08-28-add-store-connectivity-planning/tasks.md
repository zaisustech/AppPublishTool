## 1. ASC adapter

- [x] 1.1 Implement `src/integrations/asc/toolCheck.ts` detecting `process.platform === "darwin"` before probing the `asc` binary, and verify a fixture run on a non-darwin platform reports `unable_to_run` with a macOS-required detail, without invoking `asc`
- [x] 1.2 Implement `asc`-not-installed detection (binary missing on `PATH` on macOS) and verify it reports `unable_to_run` distinct from an authentication failure
- [x] 1.3 Implement `checkAuth()` wrapping `asc auth check`, and verify unit tests cover both an authenticated-account result and a no-active-account result
- [x] 1.4 Implement `findApp(bundleIdentifier)` wrapping `asc apps list` and matching by bundle identifier, and verify a fixture with a matching JSON response resolves to "found" and a fixture with no match resolves to "not found"
- [x] 1.5 Verify `findApp` refuses to run (returns a refusal result, not a call to `asc`) when given a bundle identifier fact whose status is not `VERIFIED`

## 2. GPC adapter

- [x] 2.1 Implement `src/integrations/gpc/toolCheck.ts` detecting whether the `gpc` binary is on `PATH`, and verify it reports `unable_to_run` (not `fail`) when missing
- [x] 2.2 Implement `checkAuth()` validating a configured service-account credential against `gpc`, and verify unit tests cover a valid credential, a missing credential, and a rejected credential as three distinct results
- [x] 2.3 Implement `findApp(packageName)` wrapping `gpc apps details --app <package>`, and verify a fixture where the app exists resolves to "found" and a fixture where it doesn't resolves to "not found" (never "create")
- [x] 2.4 Verify `findApp` refuses to run when given a package-name fact whose status is not `VERIFIED`
- [x] 2.5 Verify no code path in the GPC adapter calls, references, or exposes an app-listing/enumeration operation, since the underlying API has none

## 3. EAS authentication check

- [x] 3.1 Extend `src/doctor/index.ts`'s EAS check (or a new `src/integrations/eas/` module) with an `eas whoami`-backed `checkAuth()`, and verify unit tests cover an authenticated account, a not-logged-in result, and (when the EAS CLI itself is missing) that the existing tool-availability result is returned instead without attempting `whoami`

## 4. Credential storage

- [x] 4.1 Implement `zapp auth ios <asc-auth-login-args>` as a thin wrapper delegating to `asc auth login`, storing only a non-secret "iOS auth configured" marker (e.g. last-verified timestamp) in `.publisher/`, and verify no ASC key material appears in any file Zapp itself writes
- [x] 4.2 Implement `zapp auth android --service-account <path>` validating the path exists and that `gpc`'s auth check accepts it, then persisting only the file path (never its contents) to `~/.zapp/credentials.json` with mode `0600`, and verify the stored file contains a path string and no key material
- [x] 4.3 Verify `~/.zapp/credentials.json` is created outside any Git-tracked directory (the project repo), and verify a fixture run confirms `git status` in the project never lists it
- [x] 4.4 Wire the stored Android service-account path into `GPC_SERVICE_ACCOUNT_KEY_PATH` for subsequent `gpc` invocations from `doctor`/`plan`, and verify a fixture command run after `zapp auth android` succeeds without re-supplying `--service-account`
- [x] 4.5 Verify `zapp auth ios`/`zapp auth android` reject and do not persist a credential that fails its corresponding read-only auth check, without an explicit override
- [x] 4.6 Verify no command in this change (`doctor`, `plan`, `auth ios`, `auth android`) ever writes credential contents to stdout, stderr, or any log file — grep-style test over captured output for known key-file fixture contents

## 5. `doctor` integration

- [x] 5.1 Replace `checkAsc()`'s hard-coded `unable_to_run` stub in `src/doctor/index.ts` with the real ASC tool/auth check from section 1, and verify `doctor`'s ASC row reflects actual host state (macOS+authenticated, macOS+unauthenticated, or non-macOS) across three fixtures
- [x] 5.2 Replace `checkGpc()`'s hard-coded `unable_to_run` stub with the real GPC tool/auth check from section 2, and verify `doctor`'s GPC row reflects actual host state across matching fixtures
- [x] 5.3 Add the EAS authentication result from section 3 to `doctor`'s existing EAS row, and verify it reports installed-and-authenticated, installed-and-unauthenticated, and not-installed as three distinct outcomes
- [x] 5.4 Verify none of the changes in this task group alter `doctor`'s existing hard-blocker logic (`HARD_BLOCKING_CHECK_IDS`) — ASC/GPC/EAS results remain informational, consistent with FR-15's "scores are informational" rule

## 6. `zapp plan` command

- [x] 6.1 Implement `zapp plan` reading `.publisher/app-facts.json` and, for each enabled platform, evaluating the `CHECK -> REUSE | CREATE | UPDATE | BLOCK` decision per `store-resource-planning`'s spec, and verify a fixture with a `VERIFIED` bundle identifier matching an existing ASC app reports `REUSE`
- [x] 6.2 Verify a fixture with a `VERIFIED` bundle identifier matching no existing ASC app reports `CREATE` (describing, not performing, the creation)
- [x] 6.3 Verify a fixture with a `VERIFIED` package name matching no existing Play Console app reports `BLOCK` naming the required manual Play Console step, never `CREATE`
- [x] 6.4 Verify a fixture with a missing/unverified identifier for an enabled platform reports `BLOCK` naming the missing fact, without calling ASC/GPC for that platform
- [x] 6.5 Verify a fixture where ASC/GPC authentication is missing reports that authentication is required, distinct from a `BLOCK`-on-identity result
- [x] 6.6 Verify `zapp plan` makes zero mutating calls in any fixture or manual run — assert via a test double/spy that only `isAvailable`/`checkAuth`/`findApp` are ever invoked on either adapter

## 7. End-to-end verification

- [x] 7.1 Run `zapp doctor` and `zapp plan` end-to-end against a real (non-fixture) Expo project with `asc`/`gpc` installed and authenticated, and confirm both commands report accurate, real state
- [x] 7.2 Run the same commands with `asc`/`gpc` absent or unauthenticated, and confirm both commands degrade to clear `unable_to_run`/`BLOCK` results rather than crashing
- [x] 7.3 Confirm no test or manual run in this change creates, updates, or deletes any ASC or GPC resource, or any EAS project/build/credential
