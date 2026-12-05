# Share studio

The existing **Поделиться в соцсетях** action on a full movie page now opens a dedicated share workbench. The existing `ShareContent` type and `ShareCenter` props remain compatible; unit coverage also retains collection, yearbook, achievement and profile card types. No new public routes, server APIs or database changes are introduced.

## A card, not an unrelated poster preview

- Three existing cinema palettes: Aurora, Premiere and Paper. Post keeps the previous 1080×1350 export size; Story adds 1080×1920.
- The preview is an object URL for the **actual generated PNG blob**. Download and native file-share use that same blob, not a separately drawn approximation.
- The supplied moviemovie logo is embedded without redrawing its lettering. Titles wrap across up to three Unicode-safe lines; full titles remain readable in the dialog and link share. Artwork includes the subtitle but never the description/plot. The footer omits URL query strings and fragments.
- `share-card.ts` produces escaped, self-contained SVG containing only normalized PNG images, not arbitrary HTML, remote image references or user-supplied SVG.
- Images load anonymously with CORS, an abort signal and a bounded timeout. Poster/brand images are rasterized before embedding; rendering never proxies around an image host's CORS policy. A missing or restricted poster yields an explicit neutral fallback and a reload action. A missing logo uses the textual brand name and explains why.
- PNG encoding failures keep link sharing available and expose retry. Style/format/retry revisions prevent stale or previously revoked preview URLs from becoming current again. SVG/preview URLs are revoked on replacement or close; download URLs use the existing delayed revocation helper.

## Explicit sharing

Image and link workflows are separate:

- **Скачать PNG** downloads the previewed file.
- **Отправить PNG** invokes native file sharing when supported, otherwise downloads with an honest instruction to attach manually.
- Telegram and VK are ordinary safe new-tab links to their URL-sharing endpoints; they send a material link, not an uploaded PNG.
- **Меню устройства** shares the public title and URL. If unavailable it attempts to copy the link and explains the fallback.
- **Копировать ссылку** has explicit status feedback. A readonly, selectable URL field remains usable when clipboard permission is denied.
- Instagram, Discord and MAX are described as manual destinations: copy/download first, then open the service. No unsupported upload or automatic publication is claimed, and no async clipboard operation attempts to open a potentially blocked popup afterwards.

Native-share cancellation is silent; other failures preserve the card and offer manual actions. A synchronous pending guard prevents duplicate asynchronous sends. Ordinary web URLs are validated before building share links; executable schemes, credentials, control characters, backslashes and scheme-relative hosts are rejected. Card creation/sharing never adds watches, ratings, XP or popcorn.

## Modal and layout

The portal contains a named native modal `<dialog>` with an inert background, Tab/Shift+Tab endpoint wrapping, Escape/backdrop/close handling and connected-trigger focus restoration. Scroll locking follows the open dialog in CSS. Retry actions move focus to a persistent style control before removing the retry UI. Work is aborted on close; stale async results cannot update the closed workbench.

Desktop uses a sticky preview beside controls. Tablets/phones stack the preview and controls in a bounded scrollable dialog. Long words wrap without hiding the complete title. The UI follows site themes while the card retains its selected palette. Reduced-motion, reduced-transparency and forced-colors fallbacks are scoped to this workbench. Obsolete `share-center-*` and synthetic MAX-logo CSS were removed from the global stylesheet.

## Validation

- `tests/unit/share-card.test.ts`: safe URLs/social parameters, original/new dimensions, Unicode line breaking, escaping, self-contained assets, plot/query exclusion and all existing content types.
- `npm run test:share:browser`: real production app with marker-guarded isolated SQL fixtures, no external publication. Exercises six downloaded PNG signatures/dimensions and SHA-256 equality with the preview blob, five themes × six widths × two formats, long titles, guest sharing, native modal keyboard/focus, clipboard/manual/native-share capabilities, cancellation/duplicate-send guard, PNG retry, poster/brand fallbacks, asset retry and abort during close. Sharing creates no action/watch/rating mutations.
- Native OS share and clipboard capability boundaries are stubbed only at the browser API; artwork, UI, downloads and data loading are real.
- Shared browser audit diagnostics and sequential CI registration are retained. Optional `SHARE_SCREENSHOTS=1` writes captures outside Git under `/tmp/mm-share-screenshots`.

Earlier uncommitted CI-readiness/diagnostic improvements are preserved; see [browser-ci-stability.md](browser-ci-stability.md). Merge, deployment and remote CI success are separate from local validation.

## Local results

- `npm test`: **370 passing tests**, including the preserved CI-support tests and seven new card tests.
- Production build and `npm run typecheck`: **PASS**.
- `npm run lint`: **0 errors**, one existing image warning in `wrapped-share.tsx`. The preview's raw `<img>` is intentionally scoped/exempted because it displays the actual downloadable blob rather than a separately optimized poster.
- `npm run test:share:browser`: **PASS** on the final production build, including original/new sizes, all six byte-identical preview/download combinations, five site themes × six widths × two formats, actual primary-action text/background contrast of at least 4.5:1, both keyboard directions, logo/cover retry and close during pending artwork loading.
- Existing `npm run test:browser`: **PASS** across 23 pages, with no runtime/hydration errors or local HTTP 5xx.
- Existing `npm run test:detail:browser`: **PASS** for full material layout, actions/collections, drafts, seasons, responsive content and guest authorization.
- Dark/light desktop/mobile PNG previews visually reviewed. The portal's light-mode primary button has an explicit readable white foreground on the solid accent background.
- `git diff --check`: **PASS**. Screenshots/downloads remain outside Git; no merge or deployment performed.
