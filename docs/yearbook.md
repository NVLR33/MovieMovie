# Киногод: «Твой год в кадре»

Annual recap uses the authenticated `/api/wrapped?year=` data, never generated statistics. The entrance and nine manually navigated chapters remain accessible through native dialogs, keyboard, touch and the year selector. This redesign changes presentation, not watch/rating/XP calculation or persistence.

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
