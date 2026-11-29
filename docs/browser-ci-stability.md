# Browser CI: session readiness and failure evidence

## Why this follow-up exists

PR #34 was merged with two failed workflow runs. GitHub check annotations identify `test:rankings:browser` in run `46185294611` and `test:profiles:browser` in run `46185278641`. Both runs passed installation, audit, TypeScript, lint, unit tests, server-side integration checks and the production build. The remote log/archive storage could not be downloaded from the current environment, so an exact remote assertion is not claimed.

Local reproduction established two timing-sensitive failures:

- The original public-profile suite timed out evaluating the **Повторить** button after removing its error interceptor. Navigation to the public profile can mount a fresh app shell, briefly render a guest error, then replace that UI when the authenticated `/api/data` snapshot arrives. Settling only the source friends page is insufficient.
- The original ranking suite, with real `/api/data` responses delayed by one second, failed its empty-category assertion (`0 !== 9`). Public SSR content and the URL can be available before authenticated progress and category state have settled.

## Changes

- Shared `waitForAppReady(page)` waits for `.app-shell[data-hud-busy="false"]`, not a heading, elapsed time or `networkidle` (the app uses SSE).
- Ranking navigation/reload/back assertions now wait for the hydrated shell. The profile retry test also waits for the destination URL and hydrated shell before inspecting the retry control or removing the interceptor.
- The original assertions remain: real counts, current-user progress, server snapshots, relationship transitions, failure recovery, keyboard behavior, all existing viewport/theme checks and runtime errors. There are no blanket reruns, increased timeouts, skipped assertions or fake progress values.
- `AUDIT_SESSION_DELAY_MS` optionally delays actual `/api/data` responses while preserving their contents. It defaults to zero and accepts 0–5000 ms. CI runs these two suites with 1000 ms of deliberate session latency to keep exercising the race.
- Ranking fixtures now remove their registered user and related notifications as well as ratings/watches/favorites/materials, avoiding additional leftover accounts in the shared sequential audit database.
- The profile init script ignores opaque/non-HTTP documents before accessing local storage.

## Failure diagnostics

`browser-audit-support.mjs` records a named test stage and the latest 80 API responses/request failures/runtime errors. On failure it writes `failure.json`, `failure.png`, `failure.html` and a Playwright `trace.zip` under `$RUNNER_TEMP/mm-browser-artifacts/<suite>` (or `/tmp/mm-browser-artifacts/<suite>` locally). Screenshots and DOM capture are best-effort; capture errors must not replace the original test failure. Traces are discarded on success.

The existing CI failure artifact includes these files with its three-day retention. They contain only disposable local fixture sessions from the marker-guarded audit database, never production sessions. Generated evidence stays outside Git.

The suite runner still uses `set -euo pipefail` and fails the job immediately. Its check annotation now includes the final 35 log lines with GitHub workflow-command escaping for `%`, CR and LF, rather than only the suite name. This exposes the actual assertion through the Checks API even when the separate log storage is unavailable.

## Validation

- Six new unit tests cover hydrated-shell waiting, optional/bounded latency with unchanged responses, bounded evidence and trace capture despite screenshot/DOM failure, no failure files on success, and the actual workflow runner's success/failure exit propagation and annotation escaping.
- `npm test`: 363 tests pass.
- `npm run typecheck`: passes.
- `npm run lint`: no errors; the two pre-existing image warnings remain.
- Both production browser suites pass with `AUDIT_SESSION_DELAY_MS=1000`, using the isolated local audit database and real API responses. A subsequent normal-latency run of both suites also passes.
- `git diff --check`: passes.

No application code, database schema, rewards or production data changed. These local results are not a claim that a new GitHub workflow run has already passed.
