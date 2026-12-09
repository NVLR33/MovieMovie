# My cinema year

`/wrapped` now opens a yearbook overview inside the regular site shell instead of immediately taking over the screen. The existing authenticated gate remains in place.

## Experience

- A UTC-year picker, premiere panel, actual watched-material covers and a private summary of watches, unique materials, catalog-duration hours and current ratings.
- Nine chapter entry points matching the existing immersive story order. Opening a chapter starts there; the overview and story year selectors stay in sync.
- Explicit story launch and explicit export. Nothing auto-advances or publishes, and browsing does not add watches, XP or popcorn.
- Empty years offer a different year or the catalog, not fabricated statistics. Load failures offer a retry. Aborted previous-year requests cannot overwrite a newer selection.
- Accessible named chapter-progress buttons, keyboard navigation and horizontal-only swipe navigation outside form controls. The current slide redesign replaces the old desktop chapter rail with a centred cinematic stage; see [yearbook design](yearbook.md).
- Story and export use native modal dialogs with inert backgrounds, Tab wrapping, topmost Escape handling and focus restoration. If changing year replaces the launch card, focus returns to the overview heading. Scroll locking follows open dialogs in CSS rather than order-dependent nested effect cleanup.

## Data and exports

The authenticated `/api/wrapped` endpoint, database schema, aggregation and reward rules are unchanged. The picker exposes its existing accepted range, 2000 through the current UTC year. Watches use the endpoint’s UTC date boundaries; repeats count as watches, distinct material IDs count separately, and episodic duration uses the catalog’s episode count. The overview explicitly explains that ratings are **current ratings on materials watched in the selected year**, not ratings filtered by the date they were assigned.

The five canvas card subjects and three PNG sizes remain: story 1080×1920, post 1080×1350 and square 1080×1080. Their redesigned compositions, palettes and privacy controls are documented in [yearbook design](yearbook.md). The chapter shortcut now actually selects the corresponding card (time, genre, movie, achievements or summary). Controls follow the site theme while exported artwork uses its selected independent palette. PNG-generation failures can be retried, and the existing native-share fallback and object-URL cleanup remain intact.

## Validation

- `tests/unit/cinema-year.test.ts`: chapter ordering, API-aligned year range, bounded chapter entry and initial export-card mapping.
- `npm run test:year:browser`: marker-guarded isolated local database and real production app/API. Covers own-user UTC data, repeats, episodic duration, current ratings, year switching, no-data years, delayed responses, load/story retry, all nine chapters at five widths, keyboard/select behavior, nested focus/Escape, year synchronization, actual downloaded PNG signatures and dimensions for all three formats, all five card previews, export retry, route exit, guest access and no watch/XP/wallet mutations. The overview is checked in five themes at eight widths. Optional `YEAR_SCREENSHOTS=1` writes captures outside Git under `/tmp/mm-year-screenshots`.
- Registered in the existing sequential isolated CI browser job.

## Results

- `npm test`: 353 passing tests.
- `npm run build` and `npm run typecheck`: passed with isolated database/session configuration.
- `npm run lint`: no errors; the two existing image warnings remain in `share-modal.tsx` and `wrapped-share.tsx`.
- `npm run test:year:browser`: passed the complete real API/UI and export scenario, including swipe/cancellation/control guards, retry after PNG-generation failure, export frame/dialog bounds at five widths, light-theme action text and final actions scrolling clear of the fixed navigation.
- `npm run test:browser`: passed navigation across 23 pages without runtime/hydration errors or local HTTP 5xx.
- `npm run test:shell:browser`: passed the shared shell, focus/navigation and restricted-storage checks across 14 widths and two themes.
- Dark/light desktop overview and desktop-story/mobile-overview/final/export captures were visually reviewed; test screenshots and downloads remain outside Git.
- `git diff --check`: passed.

No migration, merge or deployment is part of this phase.

## Poster/export and final-card regression fix

The final chapter's five-column poster row had fixed heights (105/80/65px) while the covers retained a 2:3 aspect ratio. At wider card sizes the covers were taller than their row, overflowing the card and overlapping the share/replay/finish actions. The row now sizes intrinsically; the card/content do not flex-shrink below their contents. Square summary exports also have a dedicated compact layout, space for a two-line genre and a footer below rather than across the covers.

Remote covers previously loaded directly with `crossOrigin="anonymous"` and a five-second timeout for canvas export. An image that works in a normal `<img>` can fail that CORS request, so retrying the same card produced the same placeholders. Overview, story and canvas now share `wrappedPosterSource`: local images keep their original paths, while external images use the authenticated `/api/wrapped/poster?id=<catalog movie ID>` raster endpoint. No arbitrary URL parameter is accepted.

The endpoint reads the catalog URL itself, checks and pins public DNS addresses per request/redirect, rejects credentials/nonstandard ports/private and transition networks, and never forwards session cookies or upstream referrers. DNS/request timeouts, two redirects, a 4MB response cap, signature checks, a 20-million-input-pixel limit, bounded in-flight work and a small success cache constrain resource use. Sharp returns a resized metadata-free JPEG, not arbitrary upstream HTML/SVG. Failed responses are not cached. Existing external host failures/removed files cannot be reconstructed: the UI shows a named fallback, and export lists unavailable posters with an explicit retry rather than silently pretending the PNG is complete.

### Checks for this fix

- `npm test`: **427 passing tests**. Added source selection, public/private IPv4/IPv6 checks, URL policy, DNS pinning, redirect-to-private rejection, HTML/SVG rejection and raster re-encoding checks. Transport success tests use controlled streams, not production CDN access.
- `npm run typecheck`, `npm run build`: passed with isolated database/session configuration.
- `npm run lint`: no errors; the existing canvas-preview `<img>` optimization warning remains.
- `npm run test:year:browser`: passed the full existing real API/UI scenario (nine chapters at five widths, all output formats, year/filter/privacy/no-mutation checks and five themes × eight overview widths).
- New `npm run test:year-posters:browser`, registered in sequential CI: five covers at 320/390/760/806/1000/1440px, actual card/row/action containment, named missing-cover fallback and retry. Downloads all three summary PNG sizes and asserts every cover's actual pixels, including the former footer-overlap area. Uses controlled same-origin image responses representing remote covers, with direct cross-origin reads blocked; additionally exercises the real route's guest/invalid/missing/private-address errors. It does not depend on third-party CDNs.
- Export PNGs and desktop/mobile final screenshots reviewed under `/tmp/mm-year-screenshots` (not committed). No production database edits, migrations or deployment.
