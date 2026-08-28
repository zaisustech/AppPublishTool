## Why

PRD Phase 1 ("Read-only planning") is the load-bearing step between Phase 0 (project discovery, done) and Phase 2/3 (iOS/Android publishing, not started): before Zapp can ever create or update a store resource, it must be able to check — without mutating anything — whether that resource already exists, whether the required credentials are present and valid, and what action (`REUSE | CREATE | UPDATE | BLOCK`, per FR-3) that implies. Today `zapp doctor` reports ASC and GPC as hard-coded `unable_to_run` stubs ("not implemented yet") regardless of the host's actual state, and there is no command that tells the user what a real publish would do before doing it. This change wires real, read-only ASC/GPC/EAS connectivity checks into `doctor` and adds a `zapp plan` dry-run command, using the two specialist CLIs the user has chosen for this project: [`asc`](https://github.com/tddworks/asc-cli) for App Store Connect and [`gpc`](https://github.com/mickaelfree/google-play-connect) for Google Play.

## What Changes

- Add an ASC adapter (`src/integrations/asc/`) that shells out to the `asc` CLI for read-only operations only: tool-availability check, `asc auth check` (authentication status), and `asc apps list` (match an existing ASC app record against the verified `ios.bundleIdentifier`). The `asc` CLI is macOS-only (Swift, macOS 13+) — on any other host the adapter MUST report `unable_to_run`, never `fail`.
- Add a GPC adapter (`src/integrations/gpc/`) that shells out to the `gpc` CLI for read-only operations only: tool-availability check and `gpc apps details --app <package>` (confirm connectivity/existence for the verified `android.package`). The Google Play Developer API has **no list-apps endpoint** — an app can only be looked up by an already-known package name, and there is no programmatic way to create a new Play Console app at all (first creation is a manual Play Console step). This is a hard constraint of Google's API surface, not a gap in `gpc` or in Zapp, and it means the Android side of the CHECK model can only ever resolve to `REUSE` or a `BLOCK` that names the manual creation step — never `CREATE`.
- Extend the existing EAS tool-availability check with a read-only `eas whoami` authentication check.
- Replace `checkAsc()` / `checkGpc()` in `src/doctor/index.ts` (currently unconditional `unable_to_run` stubs) with real checks: tool installed → authenticated → (informational) resource reachable. No check performs a mutating call.
- Add `zapp plan`: a read-only dry-run command that, for each enabled platform in `.publisher/app-facts.json`, resolves the FR-3 resource model (`CHECK → REUSE | CREATE | UPDATE | BLOCK`) against the ASC/GPC adapters and prints current state, desired state, proposed action, and source of identity per platform. It performs zero mutating operations; it only reports what a later, explicit apply step (out of scope here) would do.
- Add a Zapp-owned local credential store so `asc`/`gpc`/`eas` credentials are configured once through Zapp (`zapp auth ios`, `zapp auth android`) rather than requiring the user to separately learn each CLI's own auth flow. Concrete storage mechanism (keychain vs. local file, what is and isn't persisted) is decided in design.md; it must satisfy the PRD's secret-handling rules (never committed, never printed, redacted in logs, secret paths gitignored).

## Capabilities

### New Capabilities
- `integrations/asc`: read-only App Store Connect connectivity — tool detection, auth status, app-record lookup by bundle identifier, via the `asc` CLI.
- `integrations/gpc`: read-only Google Play connectivity — tool detection, auth status, app-record lookup by package name, via the `gpc` CLI, including the no-create/no-list API constraint.
- `integrations/eas-auth`: read-only EAS authentication status check (`eas whoami`), extending the existing EAS tool-availability check.
- `store-resource-planning`: the FR-3 `CHECK → REUSE | CREATE | UPDATE | BLOCK` resource model and the `zapp plan` dry-run command that evaluates it per platform without mutating anything.
- `credentials`: Zapp's own local credential store for ASC/GPC/EAS auth material, and the `zapp auth ios` / `zapp auth android` commands that populate it.

### Modified Capabilities
(none — no capability specs exist in `openspec/specs/` yet; the two prior changes, `add-project-discovery` and `add-screenshot-engine`, have not been archived/synced to main specs)

## Impact

- New modules: `src/integrations/asc/`, `src/integrations/gpc/`, `src/integrations/eas/` (or extends the existing EAS check location), `src/credentials/` (or similar) per PRD section 12's `src/integrations/{asc,gpc,eas}` layout.
- New CLI commands: `zapp plan`, `zapp auth ios`, `zapp auth android`.
- Modified: `src/doctor/index.ts` (`checkAsc`, `checkGpc`, `checkEas`) — stub checks become real, still read-only.
- New external dependencies (developer-machine tools, not npm packages): `asc` CLI (Homebrew, macOS-only) and `gpc` CLI (Go binary).
- Depends on `.publisher/app-facts.json` (verified `ios.bundleIdentifier` / `android.package`) produced by `add-project-discovery`.
- Does not implement: creating or updating any ASC/GPC resource, EAS build/submit orchestration, bundle ID creation, or any other mutating call to either specialist tool — those belong to the iOS/Android publishing changes (PRD Phase 2/3) that consume this change's read-only plan output.
