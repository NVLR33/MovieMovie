# Cinema pet workspace

The private profile’s **Кинопитомец и попкорн** section now has one continuous workspace:

- A persistent home cinema with the pet, level progress, profile visibility, projector collection, and personalization.
- Five adjacent desks: care/missions, wallet, upgrades, wardrobe, and evolution/recent activity.
- A separate, explicit adoption screen. Opening the profile never adopts a pet.
- An expanded mobile layout: the home cinema precedes the desks, with wrapped cards and large care actions. Reduced-motion preferences stop the private pet’s idle animations.

The wallet keeps its savings goal, weekly/lifetime totals, weekly and lifetime reward claims, and private cursor-paginated history with filters/retry. Selecting a goal does not reserve funds or create a server mutation. Public pet cards retain their compact rendering and never receive wallet fields.

`cinema-pet-workspace.ts` contains display-only care availability and purchasable goals, derived from existing domain constants. The original workspace-only pass did not change policy. The progression extension below adds level-scaled authoritative prices and a final flavor mutation; no schema migration is required. Adoption rewards, level gates, once-per-UTC-day care, fractional projector carry/24-hour cap, explicit bonus claims, expected-level upgrades, and transaction/idempotency enforcement remain server-owned. Existing abort, focus/midnight refresh, pending-request and stale-snapshot guards remain intact.

## Checks

- `npm test`: includes goal derivation and care-availability tests.
- `npm run test:wallet`: existing isolated PGlite API/economy/migration/security tests.
- `npm run test:pet:browser`: production app and a marker-guarded isolated local database. Covers load/operation/history failure recovery, adoption, care/level/funds gates, collection, purchases/free equipment, expected-level upgrades, goal purchase, cursor history/filtering, customization, public-card privacy, all five desks at eight widths in five themes, and no mutation/watch creation from browsing. Optional `PET_SCREENSHOTS=1` captures screenshots under `/tmp/mm-pet-screenshots`, outside Git. Captures are not required by CI: software-rendered Chromium can stall on repeated captures after viewport changes. The layout matrix still runs in full without them.
- The browser suite uses explicit test ledger funding rather than invented movie watches. It is registered in the existing sequential isolated CI browser job.

## Validation results

- `npm test`: 349 passing tests.
- `npm run build` and `npm run typecheck`: passed with the isolated database/session environment.
- `npm run lint`: no errors; two pre-existing image warnings in `share-modal.tsx` and `wrapped-share.tsx`.
- `npm run test:wallet`: passed, including wallet reconciliation, migration audit, security and concurrent claims.
- `npm run test:personal:browser`, `npm run test:community-cinema:browser`, and `npm run test:browser`: passed, including private/public profile regressions and navigation across 23 pages.
- The full pet browser scenario and 200-case layout matrix passed; dark/light mobile and desktop captures were also reviewed. Button-content geometry excludes the shared decorative shimmer pseudo-element, whose intentionally offscreen animation is not text clipping.

No database migrations, merge, or deployment were performed for this phase.

## Detailed companion and evolution

- Twelve visual forms, one per **existing** level. XP thresholds and the level-12 finale remain unchanged; older pets keep their earned progress. The evolution desk offers explicitly labelled previews of locked forms, not a way to equip or unlock them.
- Layered SVG art includes gradients, facial expressions, curls, hands/feet, badges, cape, film bag, halo and separate director/monster details. Static art is the default for public cards, fitting-room tiles and the evolution gallery.
- Six unlimited local reactions: petting (also by tapping the character), high-five, hop, dance, peekaboo and rest. Five keyboard-accessible tickets form a repeatable untimed mini-game. **Neither free play nor previews make API mutations, spend currency or grant XP/popcorn.** Daily server care remains separate.
- Successful server acknowledgements cue feeding, celebration or outfit poses; failed requests never manufacture rewards. Idle breathing, blinking, waving, dancing, hopping, dozing, tail/tuft motion and reaction particles respect reduced motion, a persisted local pause control, page visibility and viewport visibility. Pointer gaze is bounded and animation-frame throttled; touch/reduced-motion users do not need pointer tracking.
- Six added accessories: scarf (45), headphones (90), flower (55), wizard hat (140), detective hat (160), astronaut helmet (220). Three added themes: velvet (160), garden (200), noir (240). All prices are popcorn; existing generic server ownership and transaction checks validate the expanded shared allowlist. There are now ten accessories and six paid themes in total, with one accessory slot as before.
- The fitting room previews any item for free before purchase. Previewing never purchases/equips it; owned equipment, sufficient funds and authoritative prices are still checked on the server. Existing names, privacy setting, final branch and classic/no-accessory resets remain available.

### Companion validation

- `npm test`: **422 passing tests**, including all twelve XP boundaries, both branches, all accessory renderings, bounded ticket progress and reward-free reaction policy.
- `npm run test:wallet`: passed the real API/PGlite transaction, reconciliation, security and migration regression suite.
- `npm run test:pet:browser`: passed real owner/guest API and UI flows, keyboard ticket game with no economy writes, free fitting/locked-form previews, new purchases and insufficient-funds/unowned-equipment rejection, persistence, motion pause/reduced-motion and the full **5 themes × 8 widths × 5 desks** layout matrix.
- Dark/light desktop/mobile companion screenshots and a complete forms/accessories render were visually reviewed; scratch renders/screenshots remain outside the tracked source.
- Optional `PET_LAYOUT_QUICK=1` narrows only the responsive matrix to dark/light at 390/1440 for iterative screenshot work; the default suite always uses the full matrix. Persistence checks precede the matrix because the software-rendered headless browser can stop delivering animation frames after many repeated viewport changes.
- Typecheck, production build and ESLint passed; the repository retains an unrelated `wrapped-share.tsx` image-optimization warning. No new schema migration is required.


## Level-scaled progression and final flavors

- The twelve existing XP thresholds (finale at 3500) and director/monster branches are unchanged. No progress, balance, possessions or old upgrade tiers are reset.
- `petCarePolicy` quotes cost `ceil(base × (1 + .4 × (level−1)))` and pet XP `floor(baseXP × (1 + .06 × (level−1)) × (1 + archive/10))`. At level 8, care costs **31 / 46 / 76** instead of 8 / 12 / 20. The UI shows both current price and XP and explains level scaling.
- `petUpgradePrice` scales the next base tier by `1 + .08 × (level−1)`, rounded upward. Five upgrade tracks appear in the cinema desk. Projector/archive retain their original effects. Lighting (140/320/650/1100 base), sound (160/360/720/1200) and decor (180/400/800/1400) each have four cosmetic tiers: spotlights/string lights, speakers/records, and rug/plants/trophy/curtains. No autoplay audio, income or XP bonus is added by these tracks.
- `expectedCost` is required for care and upgrades; `expectedLevel` is also required for upgrades. A changed level in another tab rejects a stale quote, rather than silently charging a higher price. The server calculates the real price under the existing wallet lock, settles old-rate projector production as before and writes the ledger atomically.
- Additional kernel folds, pores, shadows and highlights enrich the existing SVG character. At level 12 a native modal automatically offers **caramel, sea salt, cheese, chocolate, berry and rainbow**. These are different toppings, costume motifs and palettes, not just recolors. Existing max-level pets also get this choice.
- Preview all six without writes; postpone or press Escape and reopen the chooser. An explicit permanence checkbox enables the free confirmation. Focus stays in the modal and returns on closing; scrolling and reduced motion are respected. Saving errors remain visible inside it and allow retry.
- Flavor is a free, one-time choice; lower-level/unadopted/invalid/replayed requests are rejected. Concurrent final choices yield exactly one success and one zero-value `evolution:flavor` ledger entry. Already-earned branch, room, accessories, themes and XP remain.
- Rooms and flavors use allowlisted `room:kind:tier` / `flavor:id` ownership markers in the existing JSON column; no SQL migration or backfill is necessary. Room tiers must be contiguous. Public snapshots expose only appearance (including room/flavor), never balances, ownership/history or reward state. Private profile visibility remains authoritative.

### Progression checks

- `npm test`: **633 passing** including integer level-price boundaries, locked flavors, six distinct flavor/earned-room SVG renderings, and existing companion behavior.
- `npm run typecheck`, `npm run build`: passed. ESLint: no errors, one existing unrelated `wrapped-share.tsx` warning.
- `npm run test:pet:progression`: disposable PGlite actual-service checks for quotes/transaction rollback, all twelve room purchases, tier caps, insufficient funds, six max-level flavors, concurrency/replay, public privacy and exact ledger reconciliation, with no account XP/watches.
- `npm run test:pet:progression:browser`: real production UI/API, level-8 prices/debit, earned room, free reactions, automatic existing-level-12 chooser, six no-write previews, Escape/later/reopen/focus, **5 themes × 4 widths**, reachable confirmation, failed save/retry, free one-time persistence and public privacy. Optional `PET_SCREENSHOTS=1` captures `/tmp/mm-pet-evolution/flavors.png` outside Git.
- `npm run test:wallet`: passed again, including private API history, migration audit, transactional rollback, concurrent claims, fractional production and exact balance reconciliation.
- `npm run test:pet:browser`: passed again against this production build, including the complete **5 themes × 8 widths × 5 desks** matrix, free companion behavior, privacy, persistence and existing purchase flows. The new final-choice dialog screenshot was visually reviewed.
- Both progression checks are registered in CI, alongside the existing wallet and full pet browser suites.

No production data edits or deployment are part of this change. Deploy the normal production build on Timeweb Cloud; no migration/reset command is needed.
