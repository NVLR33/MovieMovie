# Wrapped / личный киногод

The current Wrapped is a new portrait story system, replacing the previous landscape/editorial slides and decorative image layers. It uses the site's typography, the user's watched catalogue titles, current ratings and completed challenges. It does not borrow another service's branding or fabricate statistics.

## Presentation

`wrapped-experience.tsx` owns authenticated fetching, cancellation, year selection, native dialog behaviour, focus, keyboard and swipe navigation. `wrapped-story-stage.tsx` renders a central **9:16** card with adjacent, clickable previews on desktop. Mobile shows one complete portrait card. Chapters never auto-advance.

`wrapped-story.css` is the only viewer stylesheet. The regular-shell entrance and share studio retain `cinema-year.css`. Old slide components, layered story/atmosphere styles, decorative WebP sets and their obsolete matrix helper were removed rather than stacked beneath the new design.

Nine chapters have nine matching export subjects:

1. **Intro** — sculpted-year typography and the user's actual watched-title posters. Short collections are centred; there is no random catalogue filler.
2. **Time** — oversized catalogue-duration hours inside a luminous lens; minutes/days and the estimate qualification are explicit.
3. **Watches** — separate standalone and episodic-material mark counts. Serial marks are **not** labelled as individual watched episodes.
4. **Genre** — favourite genre and ranked counts, never invented percentiles.
5. **First** — the earliest watch mark within the selected UTC year, its title/poster and date. This is not a claim about the person's actual first lifetime viewing.
6. **Personal tops** — up to five titles by current own rating and up to five by cumulative estimated catalogue runtime, with a poster for each leader. Empty tops have explicit fallbacks.
7. **Rhythm** — all twelve monthly counts and the busiest month.
8. **Challenges** — actually claimed completions and XP for the selected challenge year, with up to three challenge names. Zero stays zero.
9. **Summary** — a keepsake with posters, watch count, estimated hours, current average rating and genre.

The header offers direct chapter progress, year selection and close. Below the image are current-card share/download and customisation. The final chapter adds replay/finish. The image, pagination, actions and any failure notices occupy separate layout rows on mobile, so a poster warning cannot push buttons across the image. Desktop arrows flank the gallery. Reduced-motion disables the loading spin/transitions. No automatic publication, watch mutation or rewards are triggered.

## One artwork, viewer and export

`src/lib/yearbook-artwork.ts` draws the art; the story displays its local PNG Blob. The viewer's direct download and native share use that **exact Blob**. The customisation studio uses the same renderer and opens on the matching chapter, rather than falling back to a summary for half of the story.

- Story: **1080×1920**. Post: 1080×1350. Square: 1080×1080. The two shorter formats fit the full portrait composition on a matching background; they do not crop facts. Story remains the recommended format.
- Three independent palettes: Премьера (warm light/cyan), Послесвечение (violet), Матине (mint).
- Optional username in the studio. Disabling it removes the name from PNG pixels. Direct story actions share the displayed named card; the explicit customisation button exposes privacy controls.
- Portrait foreground stays within conservative story bounds x=72…1008, y=190…1700. These allowances cannot guarantee compatibility with every social app's overlays.
- Bundled **Unbounded Variable**, **Golos Text Variable** and **Rubik Variable** are loaded before drawing. No remote font, decorative asset, chart or 3D dependency is added. Light, lenses and sculpted type are procedural canvas graphics.
- Word-based wrapping, long-word fallback, bounded fitting and ellipsis handle unusual names/titles. The story has an equivalent screen-reader text layer for facts/charts/top lists.
- Posters use `wrappedPosterSource` and the authenticated same-origin raster endpoint, not CORS-dependent direct reads from remote CDNs. Failed covers retain title fallbacks and a named notice with retry. Only successful image loads are cached, scoped to the fetched private data object.
- Pending/stale image results cannot replace a newer selected chapter/year. Blob URLs are revoked on change/close. The viewer bounds neighbouring artwork preloads to the current and adjacent chapters, with rendered artwork cached only against that data object.
- Native file share requires browser support. Unsupported browsers explain the PNG-download alternative; OS menu cancellation is quiet. A successful Web Share invocation does not prove publication to a particular social service.

## Facts and privacy

`src/lib/wrapped-facts.ts` is a pure aggregation helper. The API passes already-authenticated, already-UTC-year-filtered watch rows, current own ratings intersected with watched IDs, and claimed challenge rewards for the selected year. No migration or extra database query is needed. First-watch, rating and runtime ties are deterministic by catalogue ID. Catalogue runtime preserves existing series episode-count multiplication and repeat semantics; it is not actual playback telemetry.

`GET /api/wrapped` remains authenticated and returns `Cache-Control: private, no-store`. Existing response fields remain available; the additional `facts` field supplies the new chapters. Optional `facts` in the UI allows explicit, honest fallbacks for older/synthetic responses. The existing poster endpoint retains its auth, bounded fetch/decode and SSRF guards; its policy is unchanged.

## Validation

```sh
npm run typecheck
npm test
npm run lint
npm run build
npm run test:year-artwork:browser
npm run test:year:browser
npm run test:year-posters:browser
```

Use the production server for authenticated suites: their one-shot 503 fixture is not intended for Strict Mode's development effect replays. Browser dependencies can be provided through `UI_TEST_DEPS`. Authenticated suites accept `AUDIT_BASE_URL` (localhost only) and `AUDIT_DATABASE_URL` (marker-guarded `/tmp/mm-audit-pg` socket), never production.

- Unit tests cover empty data, chronology/ties, repeats, series/standalone classification, catalogue duration, own watched-title rating intersection, bounded tops and input immutability.
- Database-free Chromium artwork test checks **81 PNG compositions** (9 chapters × 3 sizes × 3 palettes), real poster pixels, dimensions, local fonts, transformed text bounds, username removal and sparse/missing data. Outputs: `/tmp/mm-yearbook-artwork`.
- Authenticated story suite checks API facts/privacy, UTC year isolation, repeats/current ratings, load/year races, errors/retries, keyboard/touch/control guards, nested dialog focus/Escape, all nine chapters at five widths, sparse/long fixtures at four sizes, five site themes at eight entrance widths, matching share-studio subjects, PNG formats and direct current-card download/native-share byte equality. It asserts no changes to watches, XP or popcorn.
- Poster suite checks real endpoint guest/invalid/missing/private-address errors, blocked direct remote reads, named missing posters/retry, six responsive sizes, and all five real cover colours near their top/bottom in all exported sizes.
- Native-share tests stub the browser API and compare PNG bytes; actual OS/social-app publishing is not covered. `YEAR_SCREENSHOTS=1` saves local review images under `/tmp/mm-year-screenshots`, not Git. Fixture titles/covers are test data, not claimed production catalogue results.
