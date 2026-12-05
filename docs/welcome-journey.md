# Guest welcome and quiet journey guide

## Entry points

- `/` serves the welcome page to guests and the existing personalized homepage to signed-in viewers.
- The server resolves only an initial session flag. Authenticated visitors see a neutral loading state while their data arrives, not a flash of the guest welcome. A failed initial account snapshot offers a retry instead of treating the member as logged out. No account snapshot is embedded in the welcome demo.
- `/discover` is the existing discovery homepage, accessible to guests as well as members. It is the explicit “Пока просто осмотрюсь” exit from the introduction.
- `/welcome` replays the introduction for anyone. Every footer has a “Знакомство с сайтом” link.
- No redirect guard is applied to catalog, movie, world, profile or other deep links. Existing auth gates and the native authentication dialog remain authoritative.

## Story and interaction

`guest-welcome.tsx` presents the project's stated idea: a place about cinema can itself feel like an adventure, with discoveries, a personal diary, positive emotions and visible progress. It deliberately does not invent a founding date, development milestones, audience statistics or a founder biography.

Four manually controlled chapters demonstrate discovery, remembering, progression and community. Mood previews use actual catalog films and the existing mood-matching helper; empty moods get an honest empty state. Links lead to the real catalog/movie/world/collections/games/community pages.

Diary save/watch buttons are explicitly labeled as examples. They only change local component state. They never call the action/pet/auth APIs, award XP or popcorn, create watches/ratings/bookmarks, or change a signed-in account. The chapter counter describes the introduction, not account progression. Copy explains the distinction beside every playground. There is no autoplay, timer, mandatory completion, fake urgency, streak pressure or reward for touring.

Tabs support arrows, Home/End, roving focus and a labelled panel; next/back move focus to the chosen chapter. Native section anchors and visible focus remain usable. All five palettes, reduced motion and narrow layouts are supported. Artwork is lightweight CSS, not an additional remote image dependency.

## Opt-in hints

`SiteJourneyHint` is off by default. Enabling it on `/welcome` shows one small contextual note in normal document flow at the start of supported pages. It does not cover controls, intercept clicks, auto-scroll, trap focus, launch a dialog or start a checklist. A viewer can dismiss that page's note or disable all notes directly from the note. Re-enabling from the welcome page explicitly clears page dismissals.

`mg_welcome_journey_v1` stores only hint opt-in, dismissed page IDs and viewed chapter indices in this browser. Parsing bounds and deduplicates all stored values. `useSyncExternalStore` gives hydration-safe snapshots; updates propagate within the current tab and via storage events between tabs. Restricted storage falls back to memory; no server writes, telemetry or personal viewing history is involved.

## Validation

- `tests/unit/welcome-journey.test.ts`: storage validation, bounded indices, prototype-key protection, real hint destinations, guest/deep-link/session routing decisions.
- `npm run test:welcome:browser`: disposable marker-guarded local database; guest SSR, member delayed-data/no welcome flash, replay/skip, four interactive chapters, no action or XP/account mutations, real mood links, hint defaults/opt-in/dismiss/disable/persistence, blocked storage, native auth/focus, keyboard/reduced motion, five themes × nine widths × four panels.
- Existing guest tests for discovery-specific content explicitly use `/discover` rather than expecting it on the new guest `/` entry. Authenticated homepage behavior is unchanged.
- Screenshots are temporary diagnostics under `/tmp/mm-welcome-screenshots`; no generated test artifacts belong in Git.

### Confirmed local results

- Production build and typecheck passed; all 398 unit tests passed.
- Lint: no errors, one pre-existing `wrapped-share.tsx` image warning.
- Welcome browser suite passed, including failed member snapshot/retry recovery and the full 5 × 9 × 4 layout matrix. Desktop/mobile dark and light screenshots were visually reviewed.
- Branding, frame discovery, weekly pulse, ranking library and community browser suites passed.
- Real-browser smoke passed across 25 routes, including `/welcome` and `/discover`, catalog controls, deep links, material rankings, the unified leaderboard, map, reviews and a five-round game; no runtime/hydration errors or local HTTP 5xx.

The unified top-100 work already present on this branch is preserved. No schema migration, commit, push or production deployment was performed for this change.
