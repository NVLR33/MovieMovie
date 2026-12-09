# Shared cinema · release gate

Status: **not released**. This checklist is not evidence that an unchecked step passed.
The PR stays draft until the blocking checks below are completed. Do not apply migrations
or enable production automatically as a consequence of a code push.

## Automated evidence

- `npm test` — SQL/PGlite lifecycle, permissions, private ballots, rewatch, rules and queue.
- `npm run typecheck`, `npm run lint`, `npm run build` with isolated build environment.
- `npm run test:shared-choice:browser` — two browser contexts, actual SQL service, fixture
  identities and a **mock YouTube API**. Covers queue, playback transport, drift, reconnect,
  network failure and responsive bounds. Not evidence of actual provider playback.
- `npm run test:shared-choice:http` — production Next HTTP routes + real registration,
  signed HttpOnly cookies/getUser, disposable local marker-guarded database; no provider.
- Both shared-choice suites are wired into `.github/workflows/quality.yml`. A local pass
  does not mean the remote CI has passed. Review the actual PR check results.

## Blocking: real video in two browsers

This workspace's outbound host allowlist excludes YouTube. No live provider result is
claimed. Run this check from browsers with legitimate access to the service, against an
isolated/staging deployment with the four migrations applied. Use two test accounts,
not shared credentials, and video you have the right to view/embed. Do not put private
video URLs, account cookies or session tokens in screenshots, logs or the PR.

- [ ] Record date, staging commit, browsers/versions, test-account aliases (not credentials),
      service availability, and whether ads/buffering appeared.
- [ ] Host creates a room with at least two titles. Second account joins via invitation.
- [ ] One account marks a candidate watched. A plain yes must not authorize its rewatch;
      explicit per-title consent must work. Individual answers/history remain private.
- [ ] Both complete ballots. Host builds a programme from unanimous candidates and changes
      their order. A missing/no ballot must not be accepted as agreement.
- [ ] Host supplies an allowed YouTube source. Before each account clicks connect, the
      shared player must not request the YouTube API/iframe on its behalf.
- [ ] Both explicitly connect. **Observe real moving video/audio**, not just an iframe,
      ready event, server "playing" label, thumbnail or oEmbed response.
- [ ] Host play/pause/seek controls affect both real players. Verify more than once after
      buffering settles. Record observed drift/delivery delay; do not claim frame accuracy.
- [ ] If autoplay is blocked, explicit local continuation works. Volume/access remain
      personal. A blocked/private/unavailable embed shows an actionable error, not success.
- [ ] Reload the guest: queue/anchor survive but connection requires a fresh local click.
      On connecting during playback, the player catches up to the server position.
- [ ] Hide/restore a tab, briefly disconnect networking, then reconnect. Local playback
      pauses when stale; reconnection does not apply an old queued command or recreate
      false presence. Verify the current anchor is applied after reconnecting.
- [ ] Host advances the queue: both lose the old source, see the next title paused at zero,
      and reconnect only after an explicit new source is provided. No automatic watch/XP.
- [ ] Host transfer pauses the programme and removes previous host authority. Reset/leave/
      close stops the old player; reset/leave clears programme and ballots as documented.
- [ ] Repeat key controls on a mobile browser, and record any provider/region-specific
      restrictions. Rutube/VK remain **local only**, not synchronized.

## Blocking: rollout preparation

- [ ] Review PR diff, remote CI, security/privacy boundaries and known provider limitations.
- [ ] Back up target DB and confirm rollback/recovery ownership. Migration inventory is
      now 22; shared cinema adds four migrations in deterministic order:
      `shared-choice`, `shared-choice-rewatch`, `shared-choice-rules`, `shared-cinema-session`.
- [ ] Verify current migration status before execution; use the existing manual migration
      workflow only with explicit authorization. No SQL writes have been made in this task.
- [ ] Check deployed server-role privileges and RLS: browser roles must not directly read
      `mg_watch_rooms`, membership or private ballots. Verify with actual deployed roles,
      not just a superuser or PGlite. An outsider cannot read a room before explicit join.
- [ ] Plan schema-first deployment and recovery: absent schema returns 503 for the new API;
      previous local rooms remain local. Do not roll back by dropping user room data.
- [ ] After approval/deployment, repeat sign-in/invite/privacy/playback smoke with test accounts,
      observe API errors and polling load (up to 8 viewers; playback polls roughly 1/sec),
      and only then mark the feature released. No WebSocket/presence/scaling claim.

## Test outcome template

Commit/date:
Environment:
Browsers/devices:
Actual video/audio observed on both players: yes/no
Play/pause/seek/next/reload/reconnect: pass/fail + observed delay
Ads/buffering/autoplay/region restrictions:
Private data exposure / unintended watch or XP writes: none/issues
DB-role/RLS verification and migration status:
Remaining blockers:
