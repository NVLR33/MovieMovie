# День премьеры moviemovie

## Product and calendar

- **September 30, Europe/Moscow**, for every visitor. No founding year or site age is invented. `/premiere` is a permanent route in the Together menu; the holiday header link appears only on the celebration day when festive styling is enabled.
- Server-owned time determines the celebration, current reward year and capsule year. The interval is September 29 at 21:00 UTC inclusive to September 30 at 21:00 UTC exclusive. There is no client clock override, cron, catch-up gift or automatic redirect.
- A cinema-ticket invitation opens once per celebration until dismissed. Signed-in dismissal is stored on the server; guests use local storage. It can be reopened from the holiday page. The copy is a friendly short joke, with “На праздник” and “Продолжить просмотр”. Native modal semantics, focus containment/restoration, Escape and scroll locking are supported.
- Personal birthday greetings take priority if the dates coincide; the premiere invitation waits until other dialogs close. The provider is keyed to the authenticated identity to avoid showing another account's state.
- Subtle static premiere lights/header glow, no confetti. The page toggle disables styling and the automatic invitation independently of gift eligibility. The preference is server-side for members, device-local for guests. Reduced motion suppresses the lights; all five site themes are supported.

## Annual gift

- Explicitly claim **100 popcorn** and a private commemorative ticket **“Я был на премьере · YEAR”** on September 30. Tickets remain on the holiday page and in the owner's profile. Reading, posting, purchases, ratings, watched materials and referrals are not prerequisites.
- The server ignores body-supplied user IDs, years, dates and amounts. It locks the authenticated user row, then commits the unique `(user_id, year)` award, ledger source `premiere:YEAR` and wallet balance in one transaction. Concurrent retries cannot multiply the reward. Failure rolls the entire transaction back.
- Empty-wallet creation does not adopt a pet, start production, add experience or mark anything watched. Wallet history uses a readable premiere label; a successful claim refreshes an already mounted wallet studio using the existing reward-update event.

## Капсула к следующей премьере

- One film/series from the actual catalog and a trimmed **10–280-character** note per authenticated participant per year. The form requires explicit confirmation that the selected material, note and username are **public, including to guests**. Private favorites/collections are not consulted or published.
- Recommendations can be added or updated only on September 30. The `(user_id, year)` unique key updates one entry, never produces duplicate notes or extra gifts. Text is rendered as text, not HTML.
- The current capsule and previous populated years can be read all year. Year selection is validated, including rejection of future years. Pages use a 24-entry ID cursor; the owner's entry is returned separately so it remains accessible outside the current public page.
- A member can delete their own recommendation at any time, including from an archive. An administrator can remove others' entries at any time; that action is recorded in the admin audit without copying the note into audit metadata. Suspended authors are excluded from public feeds and cannot mutate the feature. Removal does not revoke gifts.
- No fabricated recommendations or fake historical totals are seeded. Empty, loading, error/retry, guest and archive states are explicit. Voting and an “Афиша” competition are intentionally deferred.

## API, storage and rollout

- `GET /api/site-premiere`: server clock, flags, available archive years and the authenticated owner's awards/preferences. Guests receive no personal awards.
- `GET /api/site-premiere?mode=capsule&year=YEAR&cursor=ID`: explicit public-entry projection and the viewer's optional own entry. No email, birthdays, claim time, wallet, favorites or collection state.
- `POST /api/site-premiere`: `dismiss`, `preferences`, `claim`, `recommend`, `remove`. Authentication, suspended-account check, shared same-origin/limited-JSON validation and typed field validation apply. All route responses, including errors, are `private, no-store`.
- `scripts/migrations/20261122-zzzzzzzz-site-premiere.sql` adds `mg_premiere_preferences`, `mg_premiere_awards`, `mg_premiere_capsule`, unique keys, feed index, note-length constraint and cascading account deletion. All tables have RLS enabled; PUBLIC and browser-role table/sequence privileges are revoked. Access is through the server API only.
- SQL bundles regenerated with `npm run db:bundle`: 15 migrations, 37 tables, 484 structural readiness checks. Apply migrations before deploying the updated app using the existing process. In this work they were applied only to the marker-guarded disposable local database, **not production**.
- Signed-in and guest clients refresh snapshots on focus/visibility and once per visible minute. Failed refreshes preserve a good snapshot; page failures have retry controls.

## Verification

- `npm test`: **436/436** passed, including Moscow midnight/year boundaries, year validation, note validation and the fixed gift.
- `npm run test:premiere`: actual route/domain against in-process PGlite. Tests eight concurrent claims, fixed amount/authenticated identity, no adoption/XP/watches, rollback/retry, annual rollover, real off-day gates, CSRF rejection, private/no-store errors, guest/public projection, own updates/deletion, admin removal/audit, pagination, suspended-author filtering and browser-role SELECT denial.
- `npm run test:premiere:browser`: real production app and isolated API for off-day gates, archive, deletion and guest access; browser-only intercepted snapshots/mutations for deterministic holiday invitation/focus/dismiss/reload, gift button, recommendation consent, opt-out and retry. Also verifies personal-birthday-first dialog sequencing and **5 themes × 4 widths**, including 320 px. The production server has no test clock backdoor. Actual holiday reward/date authority is tested in the PGlite suite, not inferred from mocked browser responses.
- Mobile invitation and desktop capsule screenshots reviewed. Optional `PREMIERE_SCREENSHOTS=1` writes `/tmp/mm-premiere-screenshots`, outside Git.
- Full ESLint: zero errors, one existing Wrapped image warning. Typecheck and production build passed with the isolated database environment. Integration suites are registered in the existing isolated CI job.
- No production migration, commit, push, merge or deployment performed.
