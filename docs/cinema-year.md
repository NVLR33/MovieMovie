# My cinema year

`/wrapped` opens an authenticated overview inside the regular site shell. The Wrapped story is launched explicitly, not automatically. See [Wrapped design and exports](yearbook.md) for the current portrait-card system, renderer and validation.

## Route and behaviour

- UTC-year picker covers 2000 through the current UTC year, matching the existing API range.
- The premiere panel uses actual watched-title covers and offers explicit story/export entry points.
- The summary explains repeat marks, distinct titles, estimated catalogue-duration hours and **current** ratings on materials watched that year. It does not imply ratings were assigned in that year.
- Ten named chapter links open the story at that chapter. Overview and story year selection stay in sync.
- Empty years offer another year or the catalogue, not fabricated statistics. Fetch failures have retry; aborted old-year responses cannot overwrite newer data.
- Native modal dialogs provide inert backgrounds, focus trapping/restoration and topmost Escape. Closing a story after its trigger was replaced by a year change restores the overview heading. CSS scroll locking follows open dialogs rather than effect cleanup order.
- The new viewer presents a central 9:16 card, adjacent desktop previews, manual progress/arrows and horizontal-only touch gestures outside form controls. Direct save/share uses the actual current artwork; customisation selects its matching subject.
- Browsing/exporting does not add watches, activity, XP or popcorn. No autoplay, automatic sharing, schema migration or production data edit is part of Wrapped.

## Data

`GET /api/wrapped?year=` uses the authenticated user and UTC watch-date bounds. Repeat watch marks count independently. Episodic time uses catalogue duration × catalogue episode count (or one if unknown); this is an estimate, not playback telemetry or episode progress.

The additive `facts` response field supplies first watch mark, standalone/episodic mark counts, up-to-five current own-rating/runtime tops, small deduplicated standalone/episodic cover subsets and claimed challenge names/XP. Computation is pure and uses the existing queries only. The endpoint remains private/no-store. Missing facts in older/synthetic responses have explicit presentation fallbacks.

## Poster safety

Overview and canvas share `wrappedPosterSource`. Local images retain their paths; external images use `/api/wrapped/poster?id=<catalogue ID>`. The endpoint accepts no arbitrary URL parameter. Its existing policy checks/pins public DNS for each request/redirect, blocks private/transition addresses and credentials/nonstandard ports, bounds time/redirects/response bytes/decode pixels/concurrency, and re-encodes raster images as metadata-free JPEG. It never forwards user cookies upstream. Failed responses are not cached. Unavailable source artwork cannot be reconstructed: title fallbacks and named retry notices remain visible.

## Tests

- `tests/unit/cinema-year.test.ts`: chapter order, year range, bounded entry and one-to-one artwork mapping.
- `tests/unit/yearbook-direction.test.ts`: distinct chapter art directions, data-driven genre worlds, count grammar and methodology coverage.
- `tests/unit/wrapped-facts.test.ts`: chronology, deterministic ties, repeat/series runtime, watched-title ratings, empty data and bounded tops.
- `npm run test:year-artwork:browser`: 90 real canvas PNGs plus six genre worlds, fonts, dimensions, transformed safe bounds, poster pixels and username privacy.
- `npm run test:year:browser`: real authenticated API/UI, manual navigation, race/error recovery, ten cards and edge-case data at mobile/desktop widths, native-dialog behaviour, direct PNG byte equality, customisation, theme/layout coverage and no activity/reward mutations.
- `npm run test:year-posters:browser`: six-size portrait/action containment, same-origin image policy, missing-cover retry and actual exported cover pixels.

Authenticated browser tests require the isolated marker-guarded local fixture. They are registered in the existing sequential isolated CI browser job. Screenshots/downloads remain outside Git. OS/social-app publication is not asserted by the stubbed Web Share checks.

### Cinematic visual direction

The ten-chapter format and data contracts are unchanged. Artwork now uses a
high-contrast festival treatment: actual watched posters at larger scale (also
as graded backdrops on intro/favourites/runtime/finale), seeded fine film grain,
light falloff and a tactile light ticket between saturated/dark chapters. Cartoon
worlds, clock, podium blocks, party confetti and collectible seals are removed.
Genre lighting is abstract, explicitly not a film still or an inferred genre poster.
Single-use aperture/develop/print entrances respect reduced motion; manual navigation
and the exact displayed-Blob download/share contract are preserved.
