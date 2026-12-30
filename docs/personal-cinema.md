# Personal cinema: diary and owned shelves

This continuation changes the **signed-in profile, Watch later and Favorites** compositions. It does not claim a new community/public-profile layout. The catalog/story-page pass is documented in `cinema-pages.md`.

## Identity-led diary

The profile begins with a full-width identity cover, followed by a configurable living-tile diary ([current profile design](profile-live-tiles.md)). The original cover skins, uploaded header, avatar/frame, name effects, display title, profile text and editing actions remain feature-owned. The avatar uploader is a named native button instead of a click-only div.

A compact **Saved by you** panel offers a manual entry into real saved films, with explicit quick view and an empty invitation to the catalog. This is not playback continuation or a personalized recommendation engine. It does not infer unfinished viewing or mark anything watched.

Shared shelf navigation connects the diary, Watch later and Favorites with real collection counts. Profile subspaces (diary, pet/popcorn, cinema card, titles) remain intact. Fixed chapter navigation is replaced by a single configurable diary: nine movable/hideable tiles include the previously fixed saved-story panel, level, command center and passport. History starts with three compact recent entries; the passport mounts its detailed map only when expanded.

Existing saved tile order and hidden widgets are migrated without losing those choices. Per-account persistence, mobile/keyboard movement and save-failure rollback are documented in `profile-live-tiles.md`. This customization is scoped to the personal profile, not the homepage. Progression, XP, achievements, pet economy, UTC passport calculations and memory data rules are unchanged.

## Interactive owned shelves

Both shelves use one composition and one pure selection predicate:

- Editorial introduction with collection size, unwatched count and count without a personal rating.
- Manual spotlight drawn only from the **current owned, filtered selection**. Changing options resets its cursor; a single item disables cycling. Filtered-empty and truly empty collections have distinct messages; neither inserts unrelated films.
- Live title/original-title/genre search; exact material format; watched/unwatched; rated/unrated by the current user; catalog order, own rating, community rating, release year and alphabetical sorting.
- Visible count/reset and the existing globally persisted cards/compact/list controls. Original collection order is explicitly called catalog order, not invented save chronology (bookmark timestamps are not available in this UI data).
- Existing shared posters, colored wishlist/favorite actions, semantic ratings and quick view. Filters and layout remain mounted while previewing. When removing the movie also removes the original trigger, quick-view close focuses `main-content` without jumping the viewport instead of leaving focus stranded.
- Guest routes keep the existing authentication gates and never render another user's personal workspace.

Selection is pure, non-mutating and deduplicates ownership by movie ID. Rating-state and own-rating sort use the signed-in user's ratings, not the public average. All filters intersect; anime formats remain distinct. No ownership data, storage schema or action APIs were added. English labels are provided for the new library controls; existing profile feature translations remain as before.

## Files and verification

- `src/components/profile/personal-cinema.tsx`: shared shelf navigation, manual saved-story entry, owned-library workspace.
- `src/components/profile/personal-cinema.css`: scoped responsive compositions, preserving feature colors and cover customization.
- `src/lib/personal-library.ts`: pure filtering/sorting helper.
- `tests/unit/personal-library.test.ts`: source-only selection, intersections, personal/public rating distinction, deterministic order and non-mutation checks.
- `tests/browser/browser-personal-cinema.mjs`: marker-guarded isolated production-browser verification; wired into CI as `test:personal:browser`. Real own/peer collection fixtures, mutations/rollback, profile text persistence, guest/empty states, focus and five themes × eight widths × three pages. Screenshots live outside Git in `/tmp/mm-personal-screenshots`.

The public-profile regression's old 1480px canvas expectation is updated to the already-shipped 1720px cinema shell. The old assertion no longer described the current app; the overflow, content bounds, all cover skins, actions and privacy checks remain in the suite. GitHub's latest PR25 annotations identify this suite as failing; the new changes still require a fresh remote run after publication.

All DB-backed validation uses the disposable marker-guarded local database. No new dependencies, migrations, production database writes or deployment.

### Local validation result

- `npm test`: **305/305 pass**.
- `npm run typecheck`, `npm run build`: pass.
- `npm run lint`: no errors; two pre-existing `no-img-element` warnings in share components.
- Production browser suites: **personal, profiles, HUD, passport, orbit, cinema experience** all pass. Shared `test:ui` also passes.
- Personal matrix: five themes × eight widths × three routes, plus five owned cover skins, actual empty shelves and English controls. Public profiles also retain their eleven-width/two-theme checks.
- `git diff --check`: clean. These are local results, not a claim of new green GitHub checks or deployment.

The public-profile fixture now uses a unique long username per run, including its friends-page lookup, so repeated isolated runs cannot collide with leftover audit users.

## Restrained visual follow-up

The existing composition and personal cover choices remain. The diary now comes
first in profile subnavigation, followed by collection/identity features; birthday
and sign-in settings come last, with unchanged deep links. The customization
button is the primary cover action. Stronger name typography, a visible active
section underline and neutral, simply rounded diary tiles replace the all-widget
tint/angle treatment. Tile shape spans, order, hidden settings, content, cover
skins and all customization functionality are unchanged.

The personal suite passes its five-theme/eight-width/three-route matrix; live tile
configuration and appearance studio regressions also pass on the isolated local
production build. See [visual-design-system.md](visual-design-system.md) for scope.

## Shelf usability follow-up

The existing introductions, manual spotlight, cards and diary composition stay in place. The shelf kicker names Watch later or Favorites rather than the generic personal collection. Copy distinguishes saved-for-later from a heart/favorite and explains that the latter does not mark a watch. Truly empty shelves describe the bookmark or heart action, in Russian and English; a filtered-empty shelf still offers reset without unrelated catalog fallback.

`personal-library-controls.tsx` is controlled presentation extracted from the existing workspace. The same `selectPersonalLibrary` predicate, options, formats, sorting, collection sources and action handlers remain unchanged.

- Visible associated search label, a 44px clear target and keyboard focus returned to the input after clearing.
- Nondefault select borders have an accent and thicker leading edge. The condition count includes a nonblank query, format, watch status and own-rating status; sorting is indicated on its field, not counted as a filter.
- Results say “Found X of Y on this shelf” with the existing single polite live region. Reset is now also available for a sort-only change or whitespace-only search.
- Reset from controls, spotlight or empty results restores the existing defaults and focuses the persistent collection section instead of a disappearing button. Ordinary field changes leave focus where it is.
- A single focus ring encloses the complete search control; no extra square input ring or decorative animation. Scoped CSS, theme variables, native selects, forced-colors markers and existing material layout controls remain.

Validation for this follow-up: 670/670 unit tests (five new controlled-component tests), typecheck, production build and lint (zero errors, one existing Wrapped image warning). The expanded personal production-browser suite passes five themes × eight widths × three routes, including nondefault shelf controls, keyboard clear/reset, sort-only reset, actual empty shelves/English, ownership-safe mutations/rollback, quick view and all original cover skins. Header/account and shell-navigation regressions also pass. Screenshots are outside Git under `/tmp/mm-personal-screenshots/controls-*`.

All browser writes are disposable fixtures in the marker-guarded isolated local DB. No production writes, API/schema/persistence/filtering changes, new rewards, automatic watch tracking or deployment.

## Collection layout switch regression

The Favorites and Watch later composition now explicitly opts its `FilmGrid` into
shared material-view selection (`selectable`). Previously, the visible shared
controls updated `mg_material_view` but the grid's default fixed-card mode ignored
that preference. Both owned shelves now apply Cards / More posters / List; home
and related-title grids intentionally retain their fixed card layout. Catalog
continues using its independent URL-backed layout controls.

Regression coverage checks actual grid columns, row-card display and compact
spacing (not only button state) on both shelves at 390px and 1440px, keyboard
activation, reload and navigation persistence, stable collection order and no
grid overflow. Existing personal filtering, ownership, quick-view/action,
empty-state and five-theme/eight-width checks continue to pass. The production
catalog discovery suite also passes. Local verification: 718 unit tests, build,
typecheck and lint with zero errors / one existing Wrapped image warning. No
schema changes, production writes or deployment.
