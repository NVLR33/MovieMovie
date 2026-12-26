# Site cursor collection

## User experience

Site settings → Cursor collection offers five original static cursor designs and an explicit System option. Premiere is the default; System removes the custom cursor attribute entirely. Selection applies immediately, persists per browser (not per account), and synchronizes across same-origin tabs. Reset settings restores Premiere; profile decoration, watch history and rewards are unaffected.

- **Premiere / Премьера:** angular lime arrow.
- **Splice / Монтаж:** orange diagonal cut.
- **Focus / Фокус:** cyan centered reticle.
- **Frame / Кадр:** gold viewfinder corners.
- **Orbit / Орбита:** violet orbit and arrow.

The gallery uses actual local cursor SVGs as previews, native grouped radios, keyboard arrow navigation, visible focus and a selection status. Russian and English labels follow the settings language. The responsive grid uses three columns on desktop and two on narrow screens.

## Implementation and accessibility

`src/lib/cursor-collection.ts` defines the whitelist, labels and hotspot coordinates. Ten local 32×32 SVG assets (normal and interactive for each design) live under `public/cursors/`. Their dark and white outlines maintain contrast on light and dark surfaces. CSS hotspot values must remain consistent with the collection metadata.

`use-cursor-preference.ts` stores `mg_cursor` through the safe browser storage wrapper; `moviemovie:cursor` updates same-tab subscribers, and the native storage event updates other tabs. A memory fallback keeps selection functional when storage is blocked. Missing storage uses Premiere; unknown values fall back to System. SSR renders the system fallback and the root-layout `CinemaCursor` controller applies the preference after hydration. No API, database migration or external asset service is involved.

Native CSS cursor URLs have OS keyword fallbacks. There is no pointer-following overlay, hidden cursor, mousemove listener, animation loop or trail. Application is restricted to fine pointers with hover and without forced colors. Coarse touch pointers and forced-colors mode retain standard behavior. Text entry, range resize, dragging, disabled/busy controls and media/iframe boundaries retain appropriate native cursor states. Custom pointer assets distinguish interactive elements. Third-party iframe contents remain under their own control.

## Verification

- `npm test`: 717 passing unit tests, including six cursor-specific tests.
- `npm run build`, `npm run typecheck`: pass.
- `npm run lint`: zero errors; one pre-existing image warning in `wrapped-share.tsx`.
- `npm run test:cursors:browser`: production-build coverage for five normal/interactive assets, six choices, native semantic states, reload, cross-tab synchronization, keyboard arrows/focus, five themes × eight widths, short dialogs, touch/coarse pointers, forced colors, reduced motion, malformed and restricted storage, declared fallback when asset requests are blocked, settings reset and no write API requests.
- `npm run test:settings:browser`: existing production settings regression suite passes.
- `npm run test:ui`: existing responsive actual-app fixture suite passes.

The cursor browser suite runs in the existing quality workflow against its disposable local test server. Browser validation above used headless Chromium; other browsers rely on standard CSS cursor support and native keyword fallbacks. The blocked-asset test verifies fallback declaration rather than a screenshot of the OS cursor (native cursor rendering is outside page screenshots).
