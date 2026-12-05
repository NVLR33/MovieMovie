# Privacy-conscious Yandex.Metrika

Counter: **114880730**. It is a public counter number, not a credential.

## What is useful in this version

- Visits/page views for an explicit allowlist of public sections and title pages. Client-side navigation is tracked once per pathname; query-only filter changes are not inflated into extra page views.
- Four JavaScript goal events, with no custom payloads:

| Identifier | Meaning | Suggested use |
| --- | --- | --- |
| `search` | Non-empty header search submitted through the app's catalog navigation | Discovery engagement |
| `title_open` | A public title page was viewed or a quick preview was opened | Catalog engagement |
| `watchlist_add` | Server confirmed adding a title to Watch later | Intention to watch |
| `rating_save` | Server confirmed saving a rating | Post-viewing participation |

These are action counts, not unique-user or unique-film counts. Repeated deliberate saves/openings may count again. Failed requests, optimistic UI alone and pre-consent actions do not count. No events are buffered for replay when someone later grants consent.

**Owner setup still required in the Metrika dashboard:** create four goals of type “JavaScript event” using exactly the identifiers above. Code emits the events; this change does not create dashboard goals or configure the Yandex account. Start with attendance, page popularity, traffic-source domains and conversions to Watch later/rating. Do not interpret these as all visitors: consent refusal, blockers, private-route exclusion and URL privacy filtering reduce coverage.

## Consent and controls

The counter script is not requested before explicit acceptance. Refusing has no impact on site functionality. The opt-in notice links to a detailed explanation; preferences can be reopened from the footer or Site settings → Privacy and analytics. The notice stays out of modal dialogs and above mobile navigation/actions.

The versioned localStorage key `mg_analytics_consent_v1` stores only `accepted` or `declined` in this browser, not in the user account. With blocked/read-only storage the choice remains valid for the current page session. Changes in other tabs are observed. Resetting theme/profile preferences does not silently grant analytics consent.

Revocation stops code-owned tracking and calls the counter's `destruct` method. It cannot retract already transmitted statistics or in-flight requests, nor erase third-party cookies remotely. Previously installed cookies can be removed through browser settings. A consent wording/purpose change should use a new consent-key version and request a fresh decision.

## Data minimization

- `webvisor`, `clickmap`, `trackLinks`, `accurateTrackBounce`, `trackHash` and `ecommerce` are explicitly **false**. Initial automatic page-view tracking is disabled with `defer: true`; explicit safe hits are sent instead.
- No screen/session recordings, forms, chat text, reviews, bug reports, search terms, emails, account IDs, user parameters, ratings/criterion values or virtual-currency transactions are passed by our integration. No dataLayer is installed.
- Public title IDs appear in page paths, intentionally; page titles are generic labels, not dynamic document/user content. A quick-preview goal does not carry a title ID or name.
- Query strings and fragments are removed from every explicit hit. External referrers are reduced to their origin; internal referrers use only the preceding safe public pathname. The tag script uses `referrerPolicy=no-referrer`; the app's document referrer policy is `strict-origin`.
- Since `reachGoal` can internally use the current browser URL, goals are dropped whenever the current URL has **any** query or fragment, or its pathname is private/stale. Thus some legitimate filtered/anchored-page actions are intentionally not counted.
- Profile, user/compare pages, saved/favorite lists, cinema-year reports, birthdays, friends, chats, rooms, auth/API, admin and unknown routes are excluded. On a transition to one, the active counter is destroyed; it can be reinitialized on a later allowed public route after consent.
- Metrika remains a third-party service: after opt-in Yandex receives technical browser/network data and may use cookies. This is **not** a claim of anonymous processing or a substitute for legal review. Site owners should reflect the actual integration, provider and consent process in their privacy/cookie documents before rollout.

## Deployment

No database migration is needed. The default origin is `https://moviemovie.ru`; the server passes the origin of `SITE_URL` (or `NEXT_PUBLIC_SITE_URL`) to the client. Keep it set to the real HTTPS production origin. Tracking is restricted to that host and its www alias, in production builds only. Localhost, IP hosts and Arena's `*.e2b.app` previews are always excluded, including when configured as SITE_URL. This keeps automated browser runs and development out of live statistics.

Set `NEXT_PUBLIC_METRIKA_ENABLED=false` and **rebuild** to disable the integration globally. The preference UI remains available and explains when the counter is disabled in the current environment. There is no noscript tracking image, because that would bypass consent.

Analytics is optional: blocked scripts, exceptions and unavailable third-party services must not break ratings, navigation or other app behavior. No production deployment or Metrika-account changes were performed as part of implementation.

## Validation

- `npm test`: allowlists, consent parsing, production-origin validation, sanitized referrers, counter options, no pre-consent calls, deduplication, safe goals, private-route pause, revocation and stale script-load cancellation.
- `npm run test:analytics:browser`: actual consent UI/runtime with a mocked Next pathname and intercepted vendor script. Asserts zero vendor requests before consent/after refusal, one script, sanitized SPA hits, event privacy, private-route destruction, persisted refusal, blocked storage, preview exclusion, keyboard focus/Escape and dark/light at four widths. **All vendor responses are mocked: these tests never contact or populate the real counter.**
- The browser suite is included in CI; screenshots and browser dependencies stay outside Git.
