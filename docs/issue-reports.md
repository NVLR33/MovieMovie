# Private issue reports

## User workflow

- Title pages have a **«Нашли ошибку?»** button. The form attaches the title ID; the server records the canonical title name.
- The footer has **«Сообщить о баге»** on every page. A compact desktop header button provides another entry. The compact header button is hidden on phones to preserve navigation/account space; title and footer entries remain available.
- Sign-in is required before opening the form. Categories: title metadata, playback/trailer, display, functionality, other. General reports omit the title-metadata choice.
- Description: 10–3000 characters. The form suggests explaining steps, actual and expected behavior. No screenshot upload or automatic browser fingerprinting.
- Only the pathname is attached: never query parameters, fragments, full referrer URLs, IP addresses or credentials. Users are warned not to include private information. Reports are not public comments.
- Successful submission shows the ticket number. Errors retain the draft; retries reuse a UUID submission key. Double-clicks are blocked. The server enforces five new reports per account per rolling hour, serialized under the submitter's database row lock. An identical retry does not consume the limit again.

## Team workflow

**Admin panel → «Ошибки и баги»** is available to administrators and moderators, not catalogue-only editors. The queue has status filtering, search by ID/description/title/author and 20-row pagination, oldest first.

Statuses: «Новая», «В работе», «Исправлена», «Закрыта без исправления». Closing requires a 3–1000 character result. Reopening is supported. The result is an internal team note; this version does not send a user notification or promise a response time.

Each update records the reviewing team member, update time and version, and appends a `report.review` event to the existing private admin audit log in the same transaction. A version conflict returns 409 instead of overwriting another team member's work. A failed update retains the local note; refresh the queue to reconcile it with the current version.

## Storage and API

Migration: `scripts/migrations/20261122-zzzzzzzzzzz-issue-reports.sql`.

`mg_issue_reports` has constrained categories/statuses/lengths, unique `(user_id, submission_id)`, queue/user-date indexes, RLS, and explicit revocation from PUBLIC and Supabase browser roles. Deleted users/titles use SET NULL; title names survive to preserve the context of a report.

- `POST /api/reports`: authenticated submitter, validated description/category/path/movie/submission UUID. Client-supplied status, author and title names are not trusted.
- `GET /api/reports?status=new&q=&page=1`: administrators/moderators only. No email addresses, submission tokens or session data in the queue response.
- `PATCH /api/reports`: administrators/moderators only, `{id, version, status, note}`. The current actor role/suspension is rechecked under lock before writing.
- Mutations use the existing same-origin JSON boundary. Every response, including errors, is private/no-store. Missing migration returns a friendly 503, not a false success.

Apply the reviewed additive migration before deployment using the existing migration runner/ledger process. Generated `scripts/supabase/01-upgrade.sql` and `03-schema-audit.sql` are maintained with `npm run db:bundle`; do not apply the individual file and the bundle independently outside the ledger process.

**No production migration or deployment was performed during implementation.** Only isolated marker-guarded PostgreSQL and in-memory PGlite were changed.

## Checks

- `npm test`: parsers, path privacy, statuses, versions and generated migration/audit inventory.
- `npm run test:reports`: actual API handlers with isolated PGlite: repeatable migrations/audit, validation, roles, CSRF, limits, retries, privacy, versions, audit rollback, reopening, deletion behavior and missing-schema handling.
- `npm run test:reports:browser`: real production app + marker-guarded local DB: guest sign-in boundary; title/footer/header entry points; keyboard focus/Escape/restore; submit failure draft/retry; persisted title/general context; pathname privacy; moderator queue/search/resolution/audit; conflict draft preservation; dark/light at 320/390/760/1440 widths.
- Both reports suites are included in `.github/workflows/quality.yml`. Browser dependencies and screenshots stay outside Git.
