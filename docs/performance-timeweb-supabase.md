# Low-budget performance: Timeweb application + Supabase PostgreSQL

This phase keeps the existing providers and data. No new paid service, Redis, schema migration, production credential access or production deployment is required. It addresses application-side amplification of the connection timeouts found in the supplied logs; it cannot repair unreachable networks or an unavailable/paused database.

## TLS incident: `SELF_SIGNED_CERT_IN_CHAIN`

The subsequent production logs confirmed certificate-chain rejection, including digest `176005965`. Strict TLS was enabled during optimization without first verifying the production CA trust configuration. Local non-TLS database tests could not validate that deployment requirement. Increasing the pool or running migrations does not fix certificate trust.

Recovery with certificate validation enabled:

1. Obtain the database CA certificate from the authenticated Supabase project's connection/database SSL settings. Use the provider's certificate, not a certificate copied from an unverified network connection.
2. Set `DB_SSL_CA` in the Timeweb **runtime** environment to the full PEM contents, including `-----BEGIN CERTIFICATE-----` and `-----END CERTIFICATE-----`. Both actual line breaks and literal `\n` sequences are accepted. This is certificate content, not a filename. Do not share the database URL or password.
3. Deploy/restart the app so its pool picks up the environment. A correct CA may solve the incident with the already deployed code if its URL has no TLS query options. With `sslmode=require`/`verify-full`, use the accompanying configuration fix: pg otherwise reparses the URL and silently replaces the custom CA. The fix removes only the redundant URL `sslmode`/`ssl` flags when an explicit CA is configured and enforces verified TLS. URL file-based certificates must be configured separately, not mixed with `DB_SSL_CA`.
4. Check `/api/health`, `/catalog`, a real movie and account login. If validation still fails, inspect the fresh cause (CA chain/hostname/expiry) rather than disabling verification.

No automatic retry with `rejectUnauthorized=false`, global `NODE_TLS_REJECT_UNAUTHORIZED=0`, or certificate download at runtime is introduced. An urgent rollback may restore the previous deployment's behavior but also restores its old connection limitations. No production certificate or credentials were accessed from this workspace.

## What changed

### Connection budget

- One `pg.Pool` per Node process, shared through `globalThis` in production as well as development, including separately bundled route/RSC code in that process.
- Default `DB_POOL_MAX=4`, configurable between 1 and 20. This is a conservative starting point, not an auto-tuner. Total connections are **pool max × processes × replicas**, plus deployments, administration and migration connections. Leave headroom in the provider's connection budget.
- Bounded connect timeout (10 seconds), server-side statement timeout (15 seconds), idle-in-transaction timeout, TCP keepalive and an idle-socket error listener. An idle socket error must not become an unhandled EventEmitter error that kills Node.
- Optional pool diagnostics contain only `total`, `idle` and `waiting` counters every 30 seconds. No URL, password, SQL or user data is emitted by this diagnostic.
- Provider TLS settings in the connection URL are respected. Without an explicit URL TLS setting, Supabase `.co` and `.com` hosts use certificate-verified TLS. Supply the provider CA with `DB_SSL_CA` (PEM, including escaped newlines) or URL `sslrootcert` when required. Do not solve a certificate failure by disabling verification.

### Public catalogue

- One bounded in-memory catalogue entry per process, default TTL 15 seconds (`CATALOG_CACHE_TTL_MS`, 0–60000). TTL 0 disables retention but still joins simultaneous reads.
- Concurrent cache misses share a single load: four SQL statements, not four per caller. Expiry and errors do not create permanent cache entries. No stale-on-error fallback is used, so deleted material is not served indefinitely during an outage.
- Local successful actions, admin mutations, series mutations and visit increments invalidate the cache after their writes. The realtime hub also invalidates before delivering a changed public revision from another instance. Without a subscriber, other-process/direct-SQL changes are visible within the short TTL.
- Invalidating while a read is in flight prevents its old result from being installed as the next cache entry.
- Only existing public catalogue data and public rating/favorite/season aggregates are cached. No session, private messages, bookmarks, individual favorite lists, notifications, or `/api/data` response is shared.

### Smaller reads

- Movie SSR and SEO share a fresh request-scoped detail read with `WHERE movie_id = ...` / `WHERE id = ...`. They no longer scan or embed the entire catalogue to render one movie. Existing client initialization subsequently loads the app snapshot as before.
- `/api/data` begins catalogue and session reads concurrently, skips five user-only reads for guests, and queries only the current user's favorite rows. Global favorite counts reuse the catalogue aggregate instead of transferring every user's favorite relationship to Node.
- The `/api/data` contract remains compatible. This is not yet a complete replacement of its community-wide scans or client-side catalogue filtering with a paginated API.

### Client/realtime load and failure behavior

- Full snapshot reads are serialized and bursts collapse to one trailing read using the latest closure. A write completed during an older read still gets a fresh follow-up; older versions cannot overwrite optimistic actions or logout. Snapshot/pulse fetches have a 25-second browser timeout rather than leaving a permanently busy UI on a hung connection.
- Public pulse reads have a separate coalescing queue.
- The SSE hub supplies the first sync after reading revisions; the handler no longer emits a duplicate unconditional initial sync.
- Failed/unavailable SSE connections close and reconnect with exponential backoff (4/8/16/32/60 seconds plus jitter). Timers/connections stop on hidden tabs and unmount. The existing once-per-minute fallback remains limited to degraded visible tabs.
- A database failure during session resolution is propagated, not reported as a valid anonymous session. Failed app snapshots return 503, `private, no-store`, and `Retry-After: 5`, preserving the last valid client state. An in-flow status notice offers manual retry; it disappears after recovery and never intercepts navigation.
- Server rendering has a Russian error boundary with manual retry and a support digest, without showing SQL or secrets.

## Recommended first deployment settings

For **one persistent Node process**, after checking the Supabase connection limit:

```dotenv
DB_POOL_MAX=4
DB_CONNECT_TIMEOUT_MS=10000
DB_STATEMENT_TIMEOUT_MS=15000
CATALOG_CACHE_TTL_MS=15000
DB_POOL_DIAGNOSTICS=true
```

1. Record the current app settings and create/verify an independent database backup before deployment. No schema change is part of this phase.
2. In Supabase **Connect**, verify the network-compatible connection method. For a persistent backend with working IPv6, direct connection is appropriate. For an IPv4-only Timeweb network use the supplied **Session pooler** connection string, not a hand-constructed hostname. See https://supabase.com/docs/guides/database/connecting-to-postgres .
3. Keep `DATABASE_URL` server-only. Configure required TLS/CA material privately in Timeweb; never paste the connection URL into tickets or chat. Migration connection settings remain independent.
4. Deploy the application. Verify `/api/health`, guest `/`, `/catalog`, a real movie, login/logout, saving/rating, and cross-tab updates.
5. Compare error counts, response times and pool waiting counters before/after. A pool stuck at `total=4, idle=0, waiting>0` needs investigation of slow/blocked SQL and workload, not an automatic increase to 20. Empty pool plus connect timeouts points toward connectivity/provider availability, though counters alone are not a complete diagnosis.
6. Disable diagnostic logging once a useful observation window has been collected. Roll back the deployment if needed; there is no schema to roll back. Set catalogue TTL to 0 to disable retention, or pool max to 1 for configuration comparison (not as a recommendation under normal concurrent load).

A read-only overview of database connection use, runnable privately in the provider's SQL editor:

```sql
SELECT application_name, state, count(*) AS connections
FROM pg_stat_activity
WHERE datname = current_database()
GROUP BY application_name, state
ORDER BY connections DESC;
```

Do not increase all timeouts to hide repeated failures. TLS/network reachability, database suspension/resource limits and lock contention still need provider-side checks if timeouts persist.

## Validation

- Unit coverage: TTL expiry, concurrent-load coalescing, rejected-load recovery, invalidation races, refresh burst/trailing-write behavior, bounded pool configuration/TLS, capped reconnect backoff.
- `npm run test:performance`: marker-guarded disposable local PostgreSQL transport; real query acquisition counts. Forty catalogue reads (20 concurrent + 20 warm) use **4 SQL statements instead of 160**, a **97.5% reduction for that unchanged-catalogue scenario**, plus invalidation and filtered detail/not-found checks. This is not a production latency or total-site speed benchmark.
- `npm run test:performance:http`: real Next server; catalogue writes/create/rate/favorite/edit/delete, immediate invalidation, detail SSR/404 and concurrent actor/other/guest response isolation. Also run locally with server-side TTL 15000 to exercise a retained warm cache.
- `npm run test:performance:browser`: controlled initial response latency and 30 live events result in two sequential snapshots with maximum concurrency one; a failed refresh preserves the member homepage, displays a retry notice and recovers without account/XP changes.
- A separate local production server with an intentionally nonexistent local database socket was browser-checked: a valid fixture session receives 503 rather than anonymous data; movie SSR displays the Russian error boundary and retry, without SQL in the UI. This does not simulate every real network failure mode.
- Existing integration/browser fixtures intentionally change SQL outside HTTP handlers, sometimes asserting immediately. CI uses TTL 0 for those fixtures; production should use the nonzero default. The query-count test explicitly enables its own nonzero TTL.
- An existing appearance browser assertion is scoped to the visible primary atlas rather than matching a second hidden/transitional SVG. This does not hide map failures; the selected map is still checked for touch gestures and scrolling.

### Confirmed local results

- Production build/typecheck passed; all 403 unit tests passed. Lint has no errors and one pre-existing `wrapped-share.tsx` image warning.
- Query-count and real HTTP cache tests passed, including HTTP mutation invalidation with a real 15-second retained cache.
- Performance browser and welcome browser suites passed with that retained-cache server. The performance suite verified maximum snapshot concurrency one, a trailing update after the initial request, failure notice, state preservation and retry recovery.
- Real-browser smoke passed across 25 routes; production HTTP suite passed 156 checks on a fresh isolated fixture.
- Weekly pulse, series navigation, appearance/map gestures, OAuth/auth (37 checks), and realtime/storage suites passed.
- Both production test app processes survived a deliberate restart of the disposable database, logged sanitized idle-connection failures, and successfully served requests after reconnection.
- Production Timeweb/Supabase settings have not been changed. No claim is made that an external network/provider outage has been fixed by these application changes.

## Further work, after measuring this phase

The remaining large cost center is `/api/data`, which still builds community statistics from global histories. Replace those scans with SQL aggregates and page-specific endpoints incrementally, with parity/privacy tests, rather than changing all API contracts in this incident fix. Catalogue pagination, a slim notification slice and bounded chat inbox queries are the next candidates. Add indexes only after checking real query plans and existing indexes. Redis, extra replicas and paid database upgrades should follow measured need, not precede it.
