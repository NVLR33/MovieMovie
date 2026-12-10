# Cinema arcade, trophy cabinet and challenge calendar

## Games: sixteen modes, seven actual board types

`/games` is a theme-aware arcade lobby with a featured letter game, miniature board
artwork, recognition/detail/comparison filters, search and device-local personal
maxima. Guests can play every mode. The chrome has no countdown, stakes or currency.
A session contains **up to five distinct puzzles**, never padded duplicates. A short
catalogue produces a disclosed shorter session; unavailable metadata produces a
focused error rather than invented directors, dates, ratings or group membership.

The nine classic catalogue quizzes are story, year, director, genre, poster,
duration, country, original title and category. Four alternatives remain useful
here, but hints and feedback explain the actual catalogue fact. Story titles and
original titles are redacted as whole names, and clue collisions are excluded after
redaction. The story can be opened in full; the poster starts out of focus and can
be revealed. The duration is the catalogue field (for a series, episode duration),
not estimated total playback time.

The other modes have their own rules and controls:

- **Кино-Вордли:** type a real catalogue title, at most twelve letters/digits, in six
  attempts. Duplicate-letter feedback reserves exact matches before allocating
  present letters. Invalid length, an unknown title or a repeated guess consumes no
  attempt. Spaces and punctuation are ignored; Е/Ё are equivalent. Native input
  supports phone keyboards and paste. Each feedback row has readable letter-state
  labels, not colour alone.
- **Кино-Поле Чудес:** discover the title on a Cyrillic/Latin/digit keyboard, with six
  allowed misses. Only relevant alphabets appear; punctuation stays visible. A
  repeated letter costs nothing. Physical keys also work from the question heading
  or after clicking a key; shortcuts are scoped to the visible modal board and
  never intercept text inputs, modifier shortcuts or exit confirmation.
- **Кино-Анаграмма:** use each letter tile once, including duplicate letters, or type
  the title. Undo, reset, a two-letter hint and three checks. Incomplete input costs
  no check. Titles longer than 24 normalised characters are omitted.
- **Хроно-Слайдер:** actually reorder four titles using labelled up/down buttons,
  then reveal years and the correct timeline. Years are valid and distinct; no
  ambiguous ties. Controls work with touch, keyboard and assistive technology,
  without requiring dragging.
- **Рейтинговая битва:** choose between two actual catalogue covers with hidden
  audience ratings. Reveal both scores after choosing. Only rated titles and
  unequal catalogue scores are used; this is not an external-service ranking.
- **Кино-Связи:** find two explicit genre groups of three or four titles each. Three
  mistakes for the board. Exact comma-separated genre tokens are used, and titles
  belonging to both selected genres are excluded, so every tile has one solution.
- **Две правды, одна ложь:** exactly **three** claims: two real metadata facts and one
  false duration claim. Feedback gives the real duration. This fixes the former
  four-option presentation that did not match its own name.

## Session, replay and saving

The native modal owns scroll locking, focus containment/restoration, heading focus
on new puzzles and action focus after answering. Escape and the close button ask
before abandoning an active session. Escape on that confirmation resumes play;
explicit exit discards it. The board remains mounted while confirmation is shown,
so typed guesses, selected letters, ordering and solved groups survive. Clicks on
inside padding do not count as backdrop dismissal. Closing/restarting is disabled
while a result write is in flight. Reduced motion disables decorative transitions.

A solved puzzle is one point; hints are tracked separately, not extra currency.
Results include clean solves, per-puzzle outcome markers, factual explanations and
an expandable recap. **Разобрать ошибки** replays only missed puzzles, without a new
server history row or another device record. A new session samples fresh catalogue
puzzles; the same title can recur across sessions, but not as padded filler within
one. Hints, skipping and answering cannot claim XP or other rewards.

`mg_arcade_v2:<user id | guest>` stores validated device-local session counts and
personal best fractions. Device maxima are explicitly labelled, not presented as
server-wide or verified records. They survive reloads, are separated between guest
and account identities, and storage denial/corruption must not interrupt play.

This is still **practice**, not verified competitive play. Public answers and scores
are calculated in the browser and can be manipulated. The existing `/api/action`
game branch is unchanged: known mode, integer score 0…5, practice-history row only,
**no XP**. For short sessions, the server stores the raw number of correct answers;
the new UI shows the actual denominator. Submission guards prevent ordinary double
clicks. Retry is not a server idempotency guarantee after an ambiguous network
failure. Failed saves stay visible with a retry action; replay never silently claims
the previous result was saved.

## Files

- `src/lib/cinema-practice.ts`: established mode identifiers and legacy four-option
  question building, retained for classic quiz selection and existing consumers.
- `src/lib/cinema-arcade.ts`: pure, injectable-RNG puzzle construction, title
  normalisation, duplicate-letter feedback, exact groups, moves and record parsing.
- `src/components/games/cinema-arcade.tsx`: session lifecycle, recap/review, optional
  device records and existing score-write adapter. Replaces the inline Games
  implementation in `movie-go-app.tsx`.
- `src/components/games/arcade-boards.tsx`: seven separate interactive boards.
- `cinema-play.tsx`: shared route navigation, redesigned lobby and native dialog.
- `cinema-arcade.css`: game-scoped visual language, touch layouts and semantic states.
  `cinema-play.css` continues to own shared progression page styling.

## Progression pages: preserved

- `/achievements`: collection overview, nearest threshold, search/category/state
  filters and Bronze/Silver/Gold/Platinum disclosures. Ownership rarity, archaeology
  and series catalogue destinations, hidden trophies and device reveal persistence
  retain their existing behaviour.
- `/challenges`: twelve selectable months, server-backed earned/completed summaries,
  completion filters and AND-combined genre/category catalogue links. Existing
  reward evaluation and claim idempotency are unchanged.

No schema migration, production data edit, achievement threshold, economy, pet,
challenge reward, hosting or deployment change is required.

## Validation

```sh
npm run typecheck
npm test
npm run lint
npm run build
npm run test:play:browser
```

The browser suite uses the production build and a marker-guarded disposable local
Unix-socket database, never production. Temporary users, catalogue fixtures, ratings,
challenge calendar, progress and game rows are cleaned up. It covers:

- All sixteen modes completing bounded non-repeating sessions and real practice
  writes, guest play/no writes, shortage messaging, save retry and unchanged XP.
- Actual title input and invalid-length safety, repeated-key safety, physical-key
  events from the heading, letter tiles, timeline ordering, correct rating selection,
  two solved genre groups and poster reveal. No test-only answer backdoor.
- Seven board types × five viewports including 320×480, keyboard/focus, preserving
  typed state through exit confirmation, guarded double submission, device record
  persistence/account scoping and non-writing mistake review.
- Existing achievement filters, all tiers, reveal/catalogue actions, twelve challenge
  months, real watch-triggered reward idempotency, and five site themes × eight
  widths × three routes without horizontal clipping.
- Legacy route smoke accepts a short game rather than requiring duplicate filler.

Screenshots remain in `/tmp/mm-play-screenshots`, not Git. No production deployment
or remote CI success is inferred from local results.

### Local validation for the arcade revision

- TypeScript and production build passed; **600 unit tests passed**.
- ESLint: zero errors, one existing `next/no-img-element` warning in the Wrapped
  share preview, unrelated to games.
- Final authenticated cinema-play suite passed, including all mechanics, real
  practice writes, retry, double-submit protection, non-writing review, records,
  progression regressions and the responsive/theme matrices above.
- Legacy route smoke passed across 25 pages, including the updated short-session
  loop. Its first attempt hit transient SQLSTATE `34000` on the isolated fixture's
  unrelated account-methods read; the full unchanged rerun passed without HTTP 5xx.
- Fresh-page desktop/mobile lobby screenshots were captured separately from the
  resize/scroll matrix for visual review. Generated images remain outside Git.
