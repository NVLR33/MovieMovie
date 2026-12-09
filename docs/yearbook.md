# Киногод: «Твой год в кадре»

Annual recap uses the authenticated `/api/wrapped?year=` data, never generated statistics. The entrance and nine manually navigated chapters remain accessible through native dialogs, keyboard, touch and the year selector. This redesign changes presentation, not watch/rating/XP calculation or persistence.

## Immersive slides — new compositions, not colour overrides

`cinema-year-slides.tsx` owns the nine compositions; `cinema-year-story.css` owns their scoped visual styles. The old inline slide renderer/styles and layered story overrides were removed. `wrapped-experience.tsx` remains the controller for authenticated data, request cancellation, years, navigation and native-dialog behaviour.

1. Editorial peach cover with a fan of the user's actual posters.
2. Perforated travel ticket showing catalog-duration hours, minutes and approximate days.
3. Photographic contact sheet with watches, distinct materials and repeated marks.
4. Genre orbit and typographic ranked ribbons (not fabricated percentages).
5. Personal newspaper review with a ten-point rating seal; no score when unrated.
6. Picture-house marquee for the highest-rated watched material; an explicitly empty frame when no favourite is rated.
7. Twelve-track equalizer preserving all monthly watch counts and an accessible textual chart description.
8. Collectible challenge pass with actual completions/XP; zero completions do not become an invented award.
9. Keepsake receipt with watch/time/rating/genre totals, actual posters and save/replay/finish actions.

The desktop stage is centred with no competing chapter rail. Every chapter remains directly reachable through the named progress segments. Mobile layouts are recomposed, not scaled desktop art; at 390×740 the final save button is visible without scrolling. Small viewports, large text and unusually long data can scroll inside the poster without covering the fixed navigation. Reduced-motion preference disables transitions/entrances. No autoplay or auto-publication was added. Existing share-studio PNG cards are retained rather than screenshots of the responsive viewer.

## Share studio

- Default: story PNG, 1080×1920. Alternatives: post 1080×1350 and square 1080×1080.
- Five compositions: summary, time, genres, favourite movie and completed challenges.
- Independent palettes: Премьера (dark/lime), Послесвечение (lilac), Матине (peach).
- Optional username. Turning it off removes it from the generated image, not merely the preview UI.
- `src/lib/yearbook-artwork.ts` owns the format definitions, safe area and canvas composition. The preview, download and native file share all use the **same Blob**, not separately rendered approximations.
- Story foreground stays within x=72…1008 and y=190…1700. This is a conservative allowance for common app chrome, not a guarantee against every social app's overlays or cropping.
- Local `Unbounded Variable` font is explicitly loaded before drawing; no third-party font requests. Text fits or wraps, with ellipsis for bounded overflow. Words wrap intact unless a single word exceeds the available width.
- Posters use the existing authenticated same-origin raster endpoint. A failed poster retains its title and an explicit retry; no CORS-dependent direct remote canvas reads.
- Web Share requires browser support for PNG files. Unsupported browsers offer the existing PNG download button; cancelling the native menu is quiet. Sharing does not guarantee automatic publication to a particular social app.
- Object URLs and stale preview results are cleaned up when selection changes or the dialog closes. Downloads report that downloading started, not that a file was definitely saved by the OS.

## Validation

Run the production build for the existing authenticated browser suites (their one-shot failure fixture is not intended for React Strict Mode effect replays). Database suites require the isolated, marker-guarded local audit fixture, never production.

```sh
npm run typecheck
npm test
npm run build
npm run test:year-artwork:browser
npm run test:year:browser
npm run test:year-posters:browser
```

Browser dependencies may be supplied through `UI_TEST_DEPS`; authenticated suites also take `AUDIT_BASE_URL` (localhost only) and `AUDIT_DATABASE_URL` (guarded `/tmp/mm-audit-pg` socket).

The database-free artwork test bundles the real renderer and local font files into Chromium. It checks 45 compositions (5 cards × 3 formats × 3 palettes), PNG dimensions, all five poster colours in exported pixels, long text bounds, username privacy and sparse/missing data. Output images are review artifacts under `/tmp/mm-yearbook-artwork`, not tracked assets.

The authenticated suites verify actual download bytes, native-share file equality with the preview (API stub, not an actual OS/app integration), cancellation, customisation, nested focus/Escape behaviour, year/error races, nine chapters at five widths, five site themes at eight widths, poster failures/retry, and no watch/XP/popcorn mutations. `YEAR_SCREENSHOTS=1` saves review screenshots under `/tmp/mm-year-screenshots`.

### Slide regression coverage

The authenticated browser suite asserts each of the nine new layout structures, final-action visibility at 390×740, and all chapters with synthetic sparse/long data at 320×568, 390×844, 760×740 and 1440×900. These presentation fixtures include missing favourite/ratings/genres/posters, zero challenges, large counts and long unbroken usernames/genres/titles; they do not mutate the database. The real-data and poster/export checks continue to run separately in the same local suite.

## Atmosphere pass: personal film worlds + neon checkpoint graphics

The supplied Kinopoisk/Discord references inform the layered gallery, depth, grids and neon linework, not copied branding or character artwork. `cinema-year-atmosphere.css` adds non-interactive, `aria-hidden` scenery behind each existing composition. The cover uses only the user's actual recap posters; the favourite movie supplies its own soft background light. Dark violet/magenta/mint soundstages alternate with textured light editorial/receipt screens. There is no automatic animation, video, new recommendation feed or new account statistic.

Two original AI-generated **abstract sets**, `public/yearbook/film-orbit.webp` and `portal.webp`, provide the reel/portal sculptures (about 120 KiB combined, 1440×810). They are decorative illustrations, not claimed film stills. Only the compressed WebP files are shipped; generation intermediates are not tracked. The assets are served locally, with no new third-party image, font or 3D-library dependency. All movie art continues through `wrappedPosterSource` and the existing authenticated raster endpoint. Normal sparse-year layouts remain intentional; no random movies fill an empty gallery.

The 48-cell watch pictogram is actual data, not decoration disguised as a statistic: `yearbookMatrix` selects an integer scale and partially fills the final cell. Its fills reconstruct the watch count exactly. A visible legend explains the scale; the existing numeric watch count remains the accessible value. Empty data yields empty cells.

PNG exports gain the same local reel/portal scenery in the dark palette, with low-contrast grid/perforation detail in all palettes. Typography, safe areas, privacy, poster fallbacks, preview/share Blob equality and actual poster pixels remain unchanged. A blocked decorative image falls back to procedural scenery without failing the export or falsely reporting a missing movie poster.

Validation adds pictogram reconstruction and local asset budget unit tests, WebP HTTP checks, an inaccessible/non-interactive scenery contract for all nine slides, normal desktop containment for dense statistics/marquee chapters, and an export test with both decorative images blocked. Existing sparse/long fixtures, mobile final-save visibility and poster/export suites remain in place.
