// Read-count regression on the marker-guarded disposable database, never production.
import assert from "node:assert/strict";
import { Client } from "pg";
async function main() {
  const url = process.env.AUDIT_DATABASE_URL;
  assert(url && new URL(url).searchParams.get("host") === "/tmp/mm-audit-pg");
  assert.equal(process.env.DATABASE_URL, url);
  const fixture = new Client({ connectionString: url });
  await fixture.connect();
  let movieId: number | undefined;
  let pool: import("pg").Pool | undefined;
  try {
    assert.equal(
      (
        await fixture.query(
          "select value from mm_audit_fixture where key='isolated'",
        )
      ).rows[0]?.value,
      "yes",
    );
    movieId = (
      await fixture.query(
        "insert into mg_movies(title,description,category,genre,year,duration,poster) values('Performance fixture','Isolated fixture','Фильм','Драма',2024,100,'/brand/moviemovie-logo.png') returning id",
      )
    ).rows[0].id;
    process.env.CATALOG_CACHE_TTL_MS = "15000";
    const data = await import("../../src/lib/data");
    pool = (await import("../../src/db")).pool;
    let reads = 0;
    pool.on("acquire", () => {
      reads++;
    });
    data.invalidateCatalogue();
    const first = await Promise.all(
      Array.from({ length: 20 }, () => data.getOverview()),
    );
    assert.equal(
      reads,
      6,
      "20 concurrent catalogue reads share six SQL statements (including viewer tag readiness/aggregation)",
    );
    assert(first.every((value) => value === first[0]));
    for (let i = 0; i < 20; i++) await data.getOverview();
    assert.equal(reads, 6, "Warm catalogue reads issue no SQL");
    await fixture.query(
      "update mg_movies set title='Updated performance fixture' where id=$1",
      [movieId],
    );
    assert.equal(
      (await data.getOverview()).find((f) => f.id === movieId)?.title,
      "Performance fixture",
    );
    data.invalidateCatalogue();
    assert.equal(
      (await data.getOverview()).find((f) => f.id === movieId)?.title,
      "Updated performance fixture",
    );
    assert.equal(
      reads,
      12,
      "One invalidation loads exactly one fresh catalogue",
    );
    const film = await data.getFilmOverview(movieId!);
    assert.equal(film?.id, movieId);
    assert.equal(film?.title, "Updated performance fixture");
    assert.equal(await data.getFilmOverview(2147483647), null);
    assert.equal(await data.getFilmOverview(2147483648), null);
    assert.equal(await data.getFilmOverview(NaN), null);
    assert.equal(
      reads,
      24,
      "Detail reads use filtered queries, including not-found",
    );
    console.log(
      "PASS performance: 40 catalogue reads reduced to one six-statement load (including viewer tags); explicit invalidation; filtered detail/not-found; no private snapshot cached. This is a query-count test, not a production latency benchmark.",
    );
  } finally {
    if (movieId)
      await fixture.query("delete from mg_movies where id=$1", [movieId]);
    await fixture.end();
    await pool?.end();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
