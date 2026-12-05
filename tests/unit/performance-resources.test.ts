import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpiringResource } from "../../src/lib/expiring-resource";
import { RefreshQueue } from "../../src/lib/refresh-queue";
import { databasePoolConfig } from "../../src/lib/database-config";
import { liveRetryDelay } from "../../src/lib/live-retry";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("catalogue coalesces concurrent reads, expires and retains no errors", async () => {
  let now = 0,
    reads = 0;
  const resource = new ExpiringResource<number>(() => now);
  const load = async () => ++reads;
  assert.deepEqual(
    await Promise.all(
      Array.from({ length: 50 }, () => resource.get(load, 100)),
    ),
    Array(50).fill(1),
  );
  assert.equal(await resource.get(load, 100), 1);
  now = 101;
  assert.equal(await resource.get(load, 100), 2);
  resource.invalidate();
  await assert.rejects(
    resource.get(async () => {
      throw Error("offline");
    }, 100),
  );
  assert.equal(await resource.get(load, 100), 3);
  assert.equal(
    await resource.get(load, 0),
    4,
    "Disabling retention bypasses an existing cached value",
  );
  assert.equal(await resource.get(load, 0), 5);
});

test("invalidation during an in-flight read cannot resurrect stale data", async () => {
  const resource = new ExpiringResource<string>();
  const old = deferred<string>();
  const oldRead = resource.get(() => old.promise, 10000);
  resource.invalidate();
  assert.equal(await resource.get(async () => "new", 10000), "new");
  old.resolve("old");
  assert.equal(await oldRead, "old");
  assert.equal(await resource.get(async () => "wrong", 10000), "new");
});

test("refresh queue serializes a burst and follows a write with the latest closure", async () => {
  const queue = new RefreshQueue();
  const gate = deferred<void>();
  const events: string[] = [];
  const first = queue.run(async () => {
    events.push("start");
    await gate.promise;
    events.push("end");
  });
  await Promise.resolve();
  for (let i = 0; i < 50; i++)
    queue.run(async () => {
      events.push(`trailing-${i}`);
    });
  gate.resolve();
  await first;
  assert.deepEqual(events, ["start", "end", "trailing-49"]);
  await assert.rejects(
    queue.run(async () => {
      throw Error("offline");
    }),
  );
  await queue.run(async () => {
    events.push("recovered");
  });
  assert.equal(events.at(-1), "recovered");
});

test("database pool is bounded and supports direct/pooler TLS without leaking URL in validation", () => {
  for (const host of [
    "db.project.supabase.co",
    "aws-0-region.pooler.supabase.com",
  ]) {
    const config = databasePoolConfig(
      `postgresql://user:secret@${host}:5432/postgres`,
      {},
    );
    assert.equal(config.max, 4);
    assert.deepEqual(config.ssl, { rejectUnauthorized: true });
    assert.equal(config.statement_timeout, 15000);
    assert.equal(config.keepAlive, true);
  }
  assert.equal(
    databasePoolConfig("postgresql://user:secret@localhost/db", {}).ssl,
    undefined,
  );
  assert.equal(
    databasePoolConfig(
      "postgresql://user:secret@db.project.supabase.co/db?sslmode=verify-full",
      {},
    ).ssl,
    undefined,
  );
  assert.deepEqual(
    databasePoolConfig("postgresql://user:secret@db.project.supabase.co/db", {
      DB_SSL_CA: "-----BEGIN CERTIFICATE-----\\nexample\\n-----END CERTIFICATE-----",
    }).ssl,
    { rejectUnauthorized: true, ca: "-----BEGIN CERTIFICATE-----\nexample\n-----END CERTIFICATE-----" },
  );
  assert.equal(
    databasePoolConfig("postgresql://user:secret@localhost/db", {
      DB_POOL_MAX: "1",
    }).max,
    1,
  );
  for (const value of ["0", "21", "-1", "NaN", "1.5", "4oops"]) {
    assert.throws(
      () =>
        databasePoolConfig("postgresql://user:secret@localhost/db", {
          DB_POOL_MAX: value,
        }),
      /DB_POOL_MAX must be an integer/,
    );
  }
});

test("live retries back off and cap with bounded jitter", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 50].map((i) => liveRetryDelay(i, () => 0)),
    [4000, 8000, 16000, 32000, 60000, 60000],
  );
  assert.equal(
    liveRetryDelay(2, () => 0.5),
    16500,
  );
});
