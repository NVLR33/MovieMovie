# Four cinema machines

The four existing selection modes now have **different physical models**, not recoloured versions of one poster strip. Eligibility and uniform selection remain in `src/lib/roulette.ts`; visuals never pick a second winner.

## The four experiences

| Mode | Model | Interaction and reveal |
| --- | --- | --- |
| Surprise / Удиви меня | The story wheel / Колесо историй | Brass rim, lights, engraved title sectors, stationary pointer, weighted base. A multi-turn rotation lands the selected sector precisely under the pointer. |
| Unwatched / Ещё не смотрел | The unseen oracle / Оракул непросмотренного | Glass sphere with reflections, moving mist, orbital markings and a carved pedestal. Mist clears to reveal the selected poster. Actual watched markers are excluded. |
| Watchlist / Из «Буду смотреть» | The watchlist jackpot / Кино-джекпот | Retro cabinet, marquee, three vertical reels with staggered stops and a moving lever. All three resolve to the **same** saved title. No coins, bets, popcorn or XP costs. |
| One evening / На один вечер | The midnight picture house / Полуночный сеанс | A miniature 35 mm projector, spinning mechanical reels, a beam and a framed screen. A moving filmstrip reveals a feature within the selected runtime. No series or unknown runtimes. |

Each has its own palette, explanatory copy, first/repeat action and result caption. Users can activate the model itself or the main button. The primary action stays sticky in the scrollable dialog on short screens. Guests/empty pools can inspect a non-interactive model preview, but cannot silently draw from a different pool.

## Selection and truthfulness

- Existing format, exact genre-token, minimum rating and evening-runtime filters intersect as before. Unrated titles fail a positive minimum-rating constraint.
- Personal modes require authentication and use actual watches/bookmarks. Empty states explain what is missing; no fabricated candidates or external recommendation calls.
- Select a winner once from the complete eligible pool, avoiding earlier draws until the initial pool is exhausted and avoiding an immediate repeat when alternatives exist. Session histories are bounded and scoped per mode; closing resets them.
- Only after selection does `rouletteDisplay` create a sample of up to eight distinct titles for the mechanism. It includes the actual winner exactly once; the UI explicitly says that the wheel is a sample and the whole filtered pool participates.
- Wheel rotation is calculated from the actual sector index. All three slot tapes and the projector finish on the same chosen material. A one-title pool also works.
- Result actions use the existing Open and Watch later flows, including save errors/retry. Already-saved titles cannot accidentally be removed by the result button.

## Lifecycle, performance and accessibility

`roulette-machines.tsx` and its scoped CSS implement the four miniatures using SVG, gradients and DOM. There are no new image assets, libraries, canvas render loops, network requests, sounds or idle animation loops. Existing poster components retain broken/missing-image fallbacks; video previews are disabled, including on the result poster.

Motion runs only during a user-initiated draw: wheel 3.6 s, oracle 3 s, slots 3.6 s, projector 3.4 s. A bounded timer completes the draw; skip reveals the same winner immediately. Reduced-motion users get an immediate result, and changing the preference mid-draw finishes it. Closing, switching mode or changing eligibility unmounts the stage and clears its timer/listener. A synchronous lock prevents double starts.

The native portal dialog retains named headings, Escape/backdrop close, focus trapping/restoration and body scroll restoration. Decorative artwork is hidden from assistive technology; its named native activation button remains accessible. The live region announces progress/result, and completion focuses the result heading without forcing a scroll. Forced-colour mode hides decorative artwork but retains copy, controls and accessible results.

## Verification

- `npm run typecheck`
- `npm test` (including `tests/unit/roulette-presentation.test.ts` and the existing eligibility/history tests)
- ESLint on changed TypeScript and browser tests
- `npm run build` with the isolated local database
- `npm run test:roulette:browser` against that production build: actual watched/watchlist filtering and saving; no repeats; single-title, empty and guest states; all four models at 320/390/768/1440 px in light/dark themes; exact wheel pointer, triple-reel and projector result alignment; natural completion of every animation, skip, resize, preference changes, keyboard and close cleanup.

Validated for this redesign: **410/410 unit tests**, typecheck, targeted ESLint, production build, and the complete four-model production-browser suite passed. The browser suite covers 32 mode/theme/width combinations plus natural animations, reduced motion, real saves and guest gating.

Browser dependencies are supplied through `UI_TEST_DEPS`. The browser suite only accepts localhost and the marker-guarded disposable audit database. Screenshots go to `/tmp/mm-roulette-screenshots`, not Git.

No schema change or production deployment is part of this redesign.

## Рулетка в каталоге

В блоке «Точка входа в твою выборку» кнопка «Кинорулетка · из этой выборки» раскрывает механизм **внутри блока**, без второго модального окна. Используются те же `SpinStage`, таблица оформления, `RouletteMachine`, правила выбора/истории, анимации, результат и действия «Открыть материал» / «Буду смотреть», что и у общей рулетки. Дублирующего алгоритма выбора нет.

Источник — весь текущий результат `filterCatalog`, не только видимые карточки или первые восемь материалов. Поиск, формат, жанр, рейтинг, просмотренность и остальные линзы уже пересечены до передачи в рулетку. Внутри доступны четыре вида: колесо, оракул, джекпот и проектор; они не расширяют выборку. Кнопка следующего материала и быстрый просмотр в заголовке блока сохранены. Пустая выборка не показывает блок.

Смена фильтров сбрасывает предыдущий розыгрыш. Смена оформления или сворачивание блока размонтирует stage и очищает таймер анимации; при закрытом блоке механизмы вообще не рендерятся. Сам розыгрыш не записывает просмотр, не начисляет XP, не тратит попкорн. Сохранение использует существующий action с проверкой входа. Глобальная рулетка из шапки/главной остаётся доступна отдельно, со своими источниками и фильтрами.

`npm run test:catalog-controls:browser` проверяет реальный production UI на изолированной БД: выбор только из двух отфильтрованных кандидатов, четыре вида × пять тем × четыре ширины, сброс при новых фильтрах, отмену незавершённой анимации и отсутствие action-запросов при вращении. Мобильный и desktop screenshots просмотрены; опционально `CATALOG_CONTROLS_SCREENSHOTS=1` сохраняет их в `/tmp/mm-catalog-controls`, вне Git.
