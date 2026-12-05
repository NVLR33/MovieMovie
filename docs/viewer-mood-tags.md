# Viewer mood tags

The title page combines ratings and the comment-drawer entry in one responsive surface. On desktop the discussion entry is to the right of the narrower rating panel; on small screens it stacks inside the same surface.

## Two sources of mood

- Existing editorial moods (`mood=cozy`, etc.) retain their current editorial/genre-fallback behavior.
- Viewer tags use `emotion=joy|moved|anxious|surprised|inspired|calm|scared|indifferent`. They use actual saved responses only, never inferred genres or an automatic mapping from editorial moods.

A title qualifies for a viewer tag if at least one person currently has that emotion in their saved response. Multiple tags may qualify for the same title. This is an indication of viewers' impressions, not a claim of consensus. Tag badges display the number of responses. The editable breakdown retains percentages with an explicit denominator; selecting up to three emotions means totals can exceed 100%.

On the title page public tags are links to the filtered catalogue, usable without signing in and with normal new-tab behavior. The “Отметить своё настроение” disclosure contains the existing authenticated selection/save flow. Unsaved selections do not create public tags. Saving replaces the user's previous response; removing their last vote removes the tag when nobody else selected it. Existing emotion IDs and answers are unchanged.

In the catalogue, “Настроение по впечатлениям зрителей” exposes the same eight tags. Viewer tags combine with all other filters, appear in active filters, support reset/undo, and round-trip through share URLs.

## Data and rollout

- Uses the existing `mg_movie_emotions` table and validation (maximum three distinct emotions). No new migration is introduced.
- Catalogue/detail snapshots include only aggregate `emotionVotes`; no voter IDs or individual answers are added to the public catalogue.
- A successful save invalidates the server catalogue cache and refreshes the current client's snapshot, so following a just-saved tag does not require reloading the page.
- Installations without the existing impressions schema keep their catalogue available with no viewer tags. The title page retains the explicit schema-unavailable message. The earlier movie-impressions migration is still a prerequisite for saving responses.
- This change does not apply production migrations or deploy the application.

## Validation

`npm test` covers validated tag URLs, actual-vote matching, combined filters and URL round-tripping. `npm run test:impressions` covers aggregate snapshots, cache invalidation after replacement, existing response compatibility and missing-schema behavior using isolated PostgreSQL. `npm run test:impressions:browser` follows a just-saved tag to catalogue results, switches to a nonmatching tag, and verifies persistence and the existing rating editor. Detail/pages/responsive browser suites cover the shared discussion surface, keyboard navigation and mobile layouts.
