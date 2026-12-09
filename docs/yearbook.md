# Wrapped / личный киногод

Wrapped is a personal cinema **celebration**, not one statistics template with changing numbers. Each chapter has its own composition, light, colour and scale. The visual language is a high-contrast cinema-festival poster: authentic watched covers, photographic backdrops, film grain, theatrical light and tactile ticket stock, not a pastel vector illustration set. The site's typography, actual watched catalogue covers and private facts connect the story. It does not copy another service's branding or invent statistics.

## Presentation

`wrapped-experience.tsx` owns authenticated fetching, cancellation, year selection, native dialog behaviour, focus, keyboard and swipe navigation. `wrapped-story-stage.tsx` renders a central **9:16** card with adjacent, clickable previews on desktop. Mobile shows one complete portrait card. Chapters never auto-advance.

`wrapped-story.css` is the only viewer stylesheet. The regular-shell entrance and share studio retain `cinema-year.css`. Old slide components, layered story/atmosphere styles, decorative WebP sets and their obsolete matrix helper were removed rather than stacked beneath the new design.

Ten chapters have ten matching export subjects:

1. **Intro / premiere wall** — oversized year, a full-bleed crop of an actual watched cover and an overlapping fan of up to six authentic covers. Sparse collections stay intentional; random titles are never added.
2. **Time / projection** — deep blue-black, monumental warm-white hours and a luminous projector cone with fine grain. No illustrated seats or statistic ring.
3. **Watches / double feature** — saturated cobalt, separate film-strip and serial-cover collections with actual mark counts. Films include feature animation/anime. Serial marks are **not** claimed as watched episodes. Missing cover collections use quiet typography rather than fake poster artwork.
4. **Genre / light world** — an abstract lighting direction follows the actual leading genre: green fantasy, indigo sci-fi, red noir, crimson drama, amber comedy or cyan cinema. It is explicitly not a movie still or evidence that unrelated covers belong to that genre. The real leading count and runners-up remain legible.
5. **First / paper ticket** — a contrasting light paper intermission, oversized date stamp, taped photographic cover and decorative barcode. Date is the earliest selected-year UTC watch mark, not a first lifetime viewing. Barcode is decorative.
6. **Favourites / personal premiere** — black/gold lighting, an enlarged winning cover with its current own rating and up to two real runners-up. Only actual rating leaders supply foreground and backdrop; missing winners are not fabricated.
7. **Runtime / marathon poster** — deep oxblood, actual leading cover enlarged into the backdrop, editorial timecode and ranked runtime titles. No cartoon clock.
8. **Rhythm / printed calendar** — saturated vermilion, peak-month ticket and all twelve counts. First peak wins ties; empty months stay zero.
9. **Challenges / closing credits** — near-black/neon, monumental actual completion count, claimed XP and up to three earned challenge titles/XP. No illustrated collectible seals or fake earned awards.
10. **Summary / festival keepsake** — graded colour banner, photographic backdrop, untouched foreground covers and clear watch/hour/rating/genre facts.

`yearbook-direction.ts` owns art directions, genre classification, Russian count endings and per-subject methodology. All three palettes retain dark, saturated and light-paper chapters rather than applying one pastel wash. Fine grain is seeded once on a small reusable raster canvas, then composited before text and foreground covers; it is deterministic, has no animation loop and cannot alter the exact current-card PNG during download. Foreground covers preserve original colours. Lighting, grain and ticket perforations encode no statistics or new rewards.

The header offers direct chapter progress, year selection and close. Below the image are current-card share/download and customisation. The final chapter adds replay/finish. A keyboard-accessible **«Как считали»** disclosure explains estimates, repeat marks, current ratings and UTC dates outside the shareable art. It is closed by default, resets on chapter changes and does not intercept story navigation. The image, pagination, actions and any failure notices occupy separate layout rows on mobile, so a poster warning cannot push buttons across the image. Desktop arrows flank the gallery. Chapter-specific aperture/develop/print entrances animate the active image only; they do not auto-advance or move focus. Entrances are one-shot (0.7–1 seconds), use opacity/transform/clip rather than flashing brightness, never auto-advance, and add no decorative overlay to the PNG. Reduced-motion disables them and the loading spin. No automatic publication, watch mutation or rewards are triggered.

## One artwork, viewer and export

`src/lib/yearbook-artwork.ts` draws the art; the story displays its local PNG Blob. The viewer's direct download and native share use that **exact Blob**. The customisation studio uses the same renderer and opens on the matching chapter, rather than falling back to a summary for half of the story.

- Story: **1080×1920**. Post: 1080×1350. Square: 1080×1080. The two shorter formats fit the full portrait composition on a matching background; they do not crop facts. Story remains the recommended format.
- Three independent palettes: Премьера (black/red/cobalt/paper), Послесвечение (black/ultraviolet/pink), Матине (black/teal/chartreuse). Each retains distinct chapter backgrounds.
- Optional username in the studio. Disabling it removes the name from PNG pixels. Direct story actions share the displayed named card; the explicit customisation button exposes privacy controls.
- Portrait foreground stays within conservative story bounds x=72…1008, y=190…1700. These allowances cannot guarantee compatibility with every social app's overlays.
- Bundled **Unbounded Variable**, **Golos Text Variable** and **Rubik Variable** are loaded before drawing. No remote font, decorative asset, chart or 3D dependency is added. Poster imagery is already selected from the private watched facts. Film stock, light falloff, projection and printed details are local canvas work; no remote decorative assets or AI pictures enter the product.
- Word-based wrapping, long-word fallback, bounded fitting and ellipsis handle unusual names/titles. The story has an equivalent screen-reader text layer for facts/charts/top lists.
- Posters use `wrappedPosterSource` and the authenticated same-origin raster endpoint, not CORS-dependent direct reads from remote CDNs. Failed covers retain title fallbacks and a named notice with retry. Only successful image loads are cached, scoped to the fetched private data object.
- Pending/stale image results cannot replace a newer selected chapter/year. Blob URLs are revoked on change/close. The viewer bounds neighbouring artwork preloads to the current and adjacent chapters, with rendered artwork cached only against that data object.
- Native file share requires browser support. Unsupported browsers explain the PNG-download alternative; OS menu cancellation is quiet. A successful Web Share invocation does not prove publication to a particular social service.

## Facts and privacy

`src/lib/wrapped-facts.ts` is a pure aggregation helper. The API passes already-authenticated, already-UTC-year-filtered watch rows, current own ratings intersected with watched IDs, and claimed challenge rewards for the selected year. Small deduplicated standalone/episodic cover subsets (up to six each) come from those same filtered watch rows. No migration or extra database query is needed. First-watch, rating and runtime ties are deterministic by catalogue ID. Catalogue runtime preserves existing series episode-count multiplication and repeat semantics; it is not actual playback telemetry.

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
- Database-free Chromium artwork test checks **90 PNG compositions** (10 chapters × 3 sizes × 3 palettes), plus six abstract genre-light cases and byte-stable film grain, real poster pixels, dimensions, local fonts, transformed text bounds, username removal and sparse/missing data. Outputs: `/tmp/mm-yearbook-artwork`.
- Authenticated story suite checks API facts/privacy, UTC year isolation, repeats/current ratings, load/year races, errors/retries, keyboard/touch/control guards, nested dialog focus/Escape, all ten chapters at five widths, sparse/long fixtures at four sizes, five site themes at eight entrance widths, matching share-studio subjects, PNG formats and direct current-card download/native-share byte equality. It asserts no changes to watches, XP or popcorn.
- Poster suite checks real endpoint guest/invalid/missing/private-address errors, blocked direct remote reads, named missing posters/retry, six responsive sizes, and all five real cover colours near their top/bottom in all exported sizes.
- Native-share tests stub the browser API and compare PNG bytes; actual OS/social-app publishing is not covered. `YEAR_SCREENSHOTS=1` saves local review images under `/tmp/mm-year-screenshots`, not Git. Fixture titles/covers are test data, not claimed production catalogue results.

For optional photographic layout review, set `YEARBOOK_REVIEW_POSTERS` to a local
folder containing five `0.jpg`…`4.jpg` fixtures when running the database-free artwork
suite. It adds `review-*.png` under `/tmp/mm-yearbook-artwork`; these are synthetic
review facts, not a user's watch history. Keep third-party review images outside Git;
production only uses the authenticated user's actual selected-year covers.
