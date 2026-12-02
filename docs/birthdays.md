# Personal birthdays and the month constellation

## User experience

- **Profile → День рождения** (`/profile?section=birthday`) collects only day and month, never birth year or age. The owner chooses an IANA timezone; the browser's zone is suggested on first setup. Impossible dates and invalid zones are rejected server-side. February 29 celebrates on February 28 in non-leap years.
- Exact-date visibility has three modes: hidden (default), accepted friends, or everyone. Public-profile date lookup enforces this on the server, including guest access for the explicit “everyone” setting. Pending requests are not friendships.
- **Separate, off-by-default calendar consent** lists the profile among the selected month's birthdays at `/birthdays`. This deliberately reveals the month but never the exact day, age, date-derived ordering, timezone or claim time. A user may consent to month-only discovery while hiding the exact date; the form explains this explicitly. The directory is authenticated, excludes suspended accounts and uses ID-cursor pagination.
- The calendar's twelve-month selector, orbital header and participant cards follow all five site themes. It is linked from community navigation and the Together menu. Friends and the calendar show upcoming birthdays in the next 30 days, including today, only for accepted friends who permit exact-date disclosure. Year rollover and leap-day handling use the viewer's timezone for upcoming-day calculations.
- On the owner's birthday, a restrained site-wide private trim and header glow appear. A native modal greeting opens when no other dialog/modal is open. It contains a short friendly stand-up-style joke and up to five actual favorites (never someone else's favorites or invented recommendations). An empty favorites list has honest empty-state copy.
- Dismissing the card is remembered server-side for that birthday year, so reloading does not nag the owner. It can be reopened in the profile. Personal festive styling and automatic greeting can be disabled without hiding/changing the date. Reduced-motion users receive static decoration. Modal focus containment, Escape, focus restoration and scroll locking are supported.

## Annual gift and anti-replay rules

- Explicit “Забрать подарок” awards **100 popcorn** and a private profile badge, **Звезда своего сезона · YEAR**. There are no cash rewards, transfers, user XP or pet XP.
- Claims use the authenticated user, server clock, stored timezone/date and fixed reward amount. Body-supplied user IDs, years and reward amounts are ignored.
- A user-row lock serializes gift/settings changes consistently with the existing wallet lock order. `mg_birthday_awards(user_id,year)` and the existing popcorn ledger source `birthday:YEAR` deduplicate retries/concurrent claims. The badge, ledger entry and balance commit in one transaction; a failure rolls them all back.
- Claiming can create an empty wallet but does **not** adopt a pet or start projector production. Existing collection/adoption/production rules remain unchanged; birthday entries have a readable wallet-history label.
- Date changes have a 30-day cooldown; permission/style changes and date removal are always available. Removing the date immediately removes discovery and private celebration, but preserves the cooldown tombstone and permanent reward deduplication. No identity/age verification is implied.
- A gift is claimable on the birthday, not automatically credited on unrelated logins. There is no cron or browser-provided date authority.

## Storage and rollout

- New additive migration: `scripts/migrations/20261122-zzzzzzz-birthdays.sql`.
- `mg_birthday_profiles` is separate from `mg_users`, preventing generic user/profile/community serializers from accidentally publishing private birthday fields. Both birthday tables have RLS enabled, browser-role privileges revoked and cascading account deletion. SQL checks also enforce valid month/day combinations and visibility values.
- `/api/birthdays` provides private owner snapshots/settings, explicit gift/dismiss actions, month-only discovery, accepted-friend reminders and permission-filtered public date lookup. JSON mutations use the shared same-origin/size-checked request boundary. Responses contain no birth year/age.
- SQL Editor bundle and full structural audit were regenerated with `npm run db:bundle`. Apply the migration **before deploying the feature** using the existing migration process. It has only been applied to the marker-guarded isolated local test database in this work, not production.
- Signed-in clients refresh their own birthday state on focus/visibility and once a minute while visible, so midnight changes do not require logging out. Failed requests do not blank a good snapshot, invent awards or affect ordinary navigation; the private settings panel offers retry.

## Validation

- `npm test`: 432 passing tests, including timezone/year boundaries, leap years, impossible inputs, explicit visibility and greeting policy.
- `npm run test:birthdays`: real in-process PGlite transactions. Eight simultaneous requests produce exactly one badge and one fixed ledger award; also covers accepted-vs-pending friendship, month-only projection, hidden dates, removal/cooldown, annual rollover, off-date rejection, SQL date checks, browser-role SELECT denial and injected failure rollback/retry.
- `npm run test:birthdays:browser`: real production app/API against the marker-guarded disposable local database. Tests all three date scopes and separate calendar consent, gift replay/forged fields, no implicit adoption/XP, favorite-filled card, dismiss/reopen/reload, private badge, settings save and festive opt-out, guest gate, directory failure/retry, removal and 5 themes × 4 widths. Browser requests replay claims sequentially; actual concurrent transaction coverage is in the in-process suite because the optional local PGlite wire transport can collide on unnamed portals under high concurrent traffic.
- `npm run test:wallet`: existing migration, wallet reconciliation, transaction and security regressions passed with the additional migration.
- Typecheck, production build and ESLint passed (only the existing Wrapped canvas-preview image warning remains).
- Mobile greeting and desktop month-calendar screenshots reviewed; optional `BIRTHDAY_SCREENSHOTS=1` writes them to `/tmp/mm-birthday-screenshots`, not Git.
- `npm run test:personal:browser` and `npm run test:community-cinema:browser`: passed existing private profile/library and community/friend/profile regressions, including real friendship actions and their full theme/width matrices.
- Both new integration scripts are registered in the existing isolated CI job. No production migration, merge or deployment was performed.
