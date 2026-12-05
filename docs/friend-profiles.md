# Friend and public profiles

## Layout ownership

`ViewUserProfile` in `src/components/app/movie-go-app.tsx` uses a public-only reading layout. The owner's configurable tile board and appearance editor are unchanged.

- The cover and connection card form the introduction, followed by in-page links.
- The read-only pet lives in `public-cinema-pet.tsx`; opening a friend profile does not lazy-load the owner's wallet/care/customization studio to render this small card. Its public API fetch remains abort-safe and optional.
- `.public-profile-diary` owns the vertical gap between the optional asynchronous public pet, level/XP summary, two reading columns and recent history. It uses a grid gap, not adjoining child margins. A private, absent or failed-to-load pet leaves no empty card or spacer.
- The two actual `.profile-column` containers stack statistics/categories and genres/ratings independently. They no longer flatten into `display: contents` or rely on implicit row placement. Below 1000 px they form one column in DOM reading order.
- Recent history is a separate full-width card; its list switches from two columns to one on smaller screens.
- Public-only styles live in `src/components/profile/friend-profile.css`, imported after the shared cosmetic styles. The cover's saved cosmetics remain controlled by the shared appearance implementation.

## Content and interaction

- Genre bar widths and displayed percentages both use the share of all watches, not a different normalization against the most popular genre. Multiple genres can belong to one film; a visible caption explains why the percentages need not sum to 100.
- Categories without watches are omitted instead of showing artificial nonzero bars for zero counts. A profile with no watches gets an explicit empty state.
- Rating rows keep film navigation and display the actual personal score prominently. History retains dates and categories.
- In-page links have native fragment navigation, focusable destinations and header clearance. Links/buttons retain visible keyboard focus.
- Friendship requests, acceptance, chat, comparison, profile retry and public-pet privacy use the existing implementations. No API, database schema, cosmetic unlocks or privacy boundary changed.

## Verification

`npm run test:profiles:browser` uses disposable accounts and SQL fixtures against the isolated local database only. It checks:

- 11 widths (320–1920 px), dark/light themes, long identity text and large numeric values;
- real bounding-box separation of all top-level cards, not only content staying inside them;
- a public pet with a long name, private pet, delayed pet response before/after insertion;
- empty profile and guest layouts, with no unintended friendship/connection controls for guests;
- all five cover skins, in-page history link, film quick view and taste comparison;
- full-history common-film count, failed/outgoing/incoming/accepted requests, live refresh, chat and transient-profile retry.

Compatibility suites: `test:community-cinema:browser` (five themes × eight widths × three pages), `test:identity:browser`, `test:pet:browser`, `test:appearance:browser`.

Build, TypeScript, lint and the unit suite are also run. Browser screenshots are temporary diagnostics under `/tmp/mm-profile-responsive-screenshots`, not repository artifacts. Preview/testing is not a production deployment.

Verified on the final production build: **392/392 unit tests**, build and TypeScript passed; lint has zero errors and one existing `wrapped-share.tsx` image warning. All five browser suites listed above passed, including the new percentage/gap assertions and the public pet after extraction from the owner's studio. `git diff --check` is clean.
