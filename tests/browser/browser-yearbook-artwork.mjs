// No database: real canvas, locally bundled fonts, controlled posters and exported PNG pixels.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import sharp from "sharp";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !["--single-process", "--disable-web-security"].includes(a),
  ),
  headless: true,
});
const out = "/tmp/mm-yearbook-artwork";
await mkdir(out, { recursive: true });
try {
  const page = await browser.newPage();
  let fonts = "";
  for (const name of ["unbounded", "golos-text", "rubik"])
    for (const subset of ["cyrillic", "latin"]) {
      const font = await readFile(
        `node_modules/@fontsource-variable/${name}/files/${name}-${subset}-wght-normal.woff2`,
      );
      const family = {
        unbounded: "Unbounded",
        "golos-text": "Golos Text",
        rubik: "Rubik",
      }[name];
      fonts += `@font-face{font-family:"${family} Variable";font-weight:100 900;src:url(data:font/woff2;base64,${font.toString("base64")}) format('woff2');unicode-range:${subset === "cyrillic" ? "U+0400-052F" : "U+0000-00FF"}}`;
    }
  const colors = ["#ef3848", "#149971", "#2285ce", "#cf741e", "#bc339e"];
  // Optional local-only review photographs are never added to Git or production data.
  const reviewPosters = process.env.YEARBOOK_REVIEW_POSTERS
    ? await Promise.all(
        [0, 1, 2, 3, 4].map((i) =>
          readFile(resolve(process.env.YEARBOOK_REVIEW_POSTERS, `${i}.jpg`)),
        ),
      )
    : [];
  const posters = await Promise.all(
    colors.map((background) =>
      sharp({ create: { width: 200, height: 300, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  );
  await page.route("http://yearbook.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/review"))
      return route.fulfill({
        contentType: "image/jpeg",
        body: reviewPosters[Number(path.slice(7))],
      });
    if (path.startsWith("/poster"))
      return route.fulfill({
        contentType: "image/png",
        body: posters[Number(path.slice(7))],
      });
    return route.fulfill({
      contentType: "text/html",
      body: `<style>${fonts}</style>`,
    });
  });
  await page.goto("http://yearbook.test");
  const bundle = await build({
    stdin: {
      contents:
        "import * as art from './src/lib/yearbook-artwork'; window.art = art;",
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    window.drawn = [];
    CanvasRenderingContext2D.prototype.fillText = function (
      value,
      x,
      y,
      ...rest
    ) {
      const m = this.measureText(value),
        t = this.getTransform();
      const offset =
        this.textAlign === "center"
          ? -m.width / 2
          : this.textAlign === "right"
            ? -m.width
            : 0;
      const corners = [
        [x + offset, y - m.actualBoundingBoxAscent],
        [x + offset + m.width, y - m.actualBoundingBoxAscent],
        [x + offset, y + m.actualBoundingBoxDescent],
        [x + offset + m.width, y + m.actualBoundingBoxDescent],
      ].map(([x, y]) => ({
        x: t.a * x + t.c * y + t.e,
        y: t.b * x + t.d * y + t.f,
      }));
      window.drawn.push({
        value,
        left: Math.min(...corners.map((p) => p.x)),
        right: Math.max(...corners.map((p) => p.x)),
        top: Math.min(...corners.map((p) => p.y)),
        bottom: Math.max(...corners.map((p) => p.y)),
      });
      return original.call(this, value, x, y, ...rest);
    };
  });
  const data = {
    year: 2026,
    username: "НевероятноДлинноеИмя".repeat(5),
    watches: 12345,
    uniqueMovies: 120,
    minutes: 74400,
    hours: 1240,
    days: 51.7,
    topGenres: [
      { name: "Научная фантастика и приключения", count: 50 },
      { name: "Драма", count: 30 },
      { name: "Комедия", count: 20 },
      { name: "Детектив", count: 12 },
    ],
    months: [1, 3, 4, 5, 12, 0, 4, 2, 1, 8, 3, 6],
    bestMonth: { name: "Май", count: 12 },
    averageRating: 8.4,
    ratingsCount: 120,
    bestMovie: {
      id: 1,
      title:
        "Невероятные приключения очень длинного названия фильма на краю вселенной ".repeat(
          3,
        ),
      poster: "/poster0",
      rating: 9.5,
    },
    challengesCompleted: 12,
    challengeXP: 3600,
    posters: Array.from({ length: 5 }, (_, i) => ({
      id: i + 1,
      title: `Фильм ${i + 1}`,
      poster: `/poster${i}`,
    })),
    hasData: true,
  };
  data.facts = {
    firstWatch: {
      ...data.bestMovie,
      date: "2026-01-02T12:00:00Z",
      category: "Фильм",
    },
    standaloneMarks: 42,
    episodicMarks: 19,
    standalonePosters: data.posters.slice(0, 3),
    episodicPosters: data.posters.slice(3),
    topRated: data.posters.map((movie) => ({ ...movie, rating: 9.5 })),
    topTime: data.posters.map((movie) => ({ ...movie, minutes: 1200 })),
    completedChallenges: [
      { title: "НевероятноДлинноеНазваниеЧелленджа".repeat(6), xp: 120 },
    ],
  };
  let count = 0;
  for (const format of ["story", "post", "square"])
    for (const theme of ["premiere", "afterglow", "matinee"])
      for (const card of [
        "intro",
        "time",
        "watches",
        "genre",
        "first",
        "movie",
        "runtime",
        "months",
        "achievements",
        "summary",
      ]) {
        const result = await page.evaluate(
          async ({ data, format, theme, card }) => {
            window.drawn = [];
            const missing = [],
              blob = await window.art.renderYearbookArtwork(
                data,
                format,
                card,
                theme,
                true,
                missing,
              );
            const bytes = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result.split(",")[1]);
                reader.readAsDataURL(blob);
              }),
              drawn = window.drawn;
            window.drawn = [];
            await window.art.renderYearbookArtwork(
              data,
              format,
              card,
              theme,
              false,
              [],
            );
            return {
              bytes,
              drawn,
              privateDrawn: window.drawn,
              missing,
              safe: window.art.yearbookSafeArea(format),
            };
          },
          { data, format, theme, card },
        );
        assert.deepEqual(result.missing, []);
        assert(
          result.drawn.some((row) => row.value.startsWith("@")),
          `${format}/${card}: name visible`,
        );
        assert(
          !result.privateDrawn.some((row) => row.value.startsWith("@")),
          `${format}/${card}: name removed from pixels`,
        );
        for (const row of result.drawn) {
          assert(
            row.left >= result.safe.left - 1 &&
              row.right <= result.safe.right + 1,
            `${format}/${card} horizontal overflow: ${JSON.stringify(row)}`,
          );
          assert(
            row.top >= result.safe.top - 1 &&
              row.bottom <= result.safe.bottom + 8,
            `${format}/${card} vertical safe area: ${JSON.stringify(row)}`,
          );
        }
        const png = Buffer.from(result.bytes, "base64"),
          meta = await sharp(png).metadata();
        assert.equal(meta.width, 1080);
        assert.equal(meta.height, result.safe.height);
        if (theme === "premiere" && card === "summary") {
          const pixels = await sharp(png).removeAlpha().raw().toBuffer();
          for (const hex of colors) {
            const rgb = hex
              .slice(1)
              .match(/../g)
              .map((value) => parseInt(value, 16));
            let seen = 0;
            for (let i = 0; i < pixels.length; i += 3)
              if (rgb.every((value, ch) => pixels[i + ch] === value)) seen++;
            assert(
              seen > 10000,
              `${format}: each actual poster colour survives export`,
            );
          }
        }
        await writeFile(`${out}/${format}-${theme}-${card}.png`, png);
        count++;
      }
  // Every illustrated genre world is real canvas artwork, including the generic fallback.
  for (const [name, world] of [
    ["Фэнтези", "portal"],
    ["Фантастика", "cosmos"],
    ["Детектив", "noir"],
    ["Драма", "curtain"],
    ["Комедия", "sunrise"],
    ["Музыка", "cinema"],
  ]) {
    const result = await page.evaluate(
      async ({ data, name }) => {
        window.drawn = [];
        const missing = [];
        const blob = await window.art.renderYearbookArtwork(
          { ...data, username: "Зритель", topGenres: [{ name, count: 37 }] },
          "story",
          "genre",
          "premiere",
          false,
          missing,
        );
        const bytes = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(",")[1]);
          reader.readAsDataURL(blob);
        });
        return { bytes, drawn: window.drawn, missing };
      },
      { data, name },
    );
    assert.deepEqual(result.missing, []);
    for (const row of result.drawn) {
      assert(
        row.left >= 71 && row.right <= 1009,
        `${world}: horizontal bounds`,
      );
      assert(row.top >= 189 && row.bottom <= 1708, `${world}: vertical bounds`);
    }
    await writeFile(
      `${out}/genre-world-${world}.png`,
      Buffer.from(result.bytes, "base64"),
    );
  }
  // Deterministic film stock: rerendering the same private facts produces identical bytes.
  const stable = await page.evaluate(async (data) => {
    const draw = async () => {
      const blob = await window.art.renderYearbookArtwork(
        data,
        "story",
        "intro",
        "premiere",
        false,
        [],
      );
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    };
    return [await draw(), await draw()];
  }, data);
  assert.equal(
    stable[0],
    stable[1],
    "grain and lighting never change the saved frame",
  );
  if (reviewPosters.length) {
    const names = [
      "Мстители: Финал",
      "Форсаж",
      "Саахо",
      "Киноистория IV",
      "Киноистория V",
    ];
    const review = {
      ...data,
      username: "Зритель",
      watches: 127,
      hours: 248,
      minutes: 14880,
      days: 10.3,
      topGenres: [
        { name: "Фантастика", count: 48 },
        { name: "Драма", count: 32 },
        { name: "Приключения", count: 27 },
      ],
      posters: data.posters.map((item, i) => ({
        ...item,
        title: names[i],
        poster: `/review${i}`,
      })),
    };
    review.facts = {
      ...data.facts,
      firstWatch: {
        ...review.posters[2],
        date: "2026-01-02T12:00:00Z",
        category: "Фильм",
      },
      standalonePosters: review.posters.slice(0, 3),
      episodicPosters: [],
      topRated: review.posters
        .slice(0, 3)
        .map((item, i) => ({ ...item, rating: 9.5 - i * 0.5 })),
      topTime: review.posters.map((item, i) => ({
        ...item,
        minutes: 1200 - i * 120,
      })),
      completedChallenges: [
        { title: "Большое кино", xp: 1200 },
        { title: "За пределами жанра", xp: 600 },
      ],
    };
    for (const { id } of await page.evaluate(() => window.art.YEARBOOK_CARDS)) {
      const bytes = await page.evaluate(
        async ({ data, id }) => {
          const blob = await window.art.renderYearbookArtwork(
            data,
            "story",
            id,
            "premiere",
            true,
            [],
          );
          return new Promise((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result.split(",")[1]);
            r.readAsDataURL(blob);
          });
        },
        { data: review, id },
      );
      await writeFile(`${out}/review-${id}.png`, Buffer.from(bytes, "base64"));
    }
  }
  const sparse = await page.evaluate(async () => {
    const data = {
      year: 2026,
      username: "User",
      watches: 1,
      uniqueMovies: 1,
      minutes: 0,
      hours: 0,
      days: 0,
      topGenres: [],
      months: Array(12).fill(0),
      bestMonth: null,
      averageRating: null,
      ratingsCount: 0,
      bestMovie: null,
      challengesCompleted: 0,
      challengeXP: 0,
      posters: [{ id: 0, title: "Без постера", poster: "" }],
      hasData: true,
    };
    const missing = [];
    for (const { id } of window.art.YEARBOOK_CARDS) {
      const blob = await window.art.renderYearbookArtwork(
        data,
        "story",
        id,
        "premiere",
        false,
        missing,
      );
      if (!blob.size) throw Error("Empty PNG");
    }
    return missing;
  });
  assert.deepEqual(sparse, ["Без постера"]);
  console.log(
    `PASS ${count} PNG compositions: dimensions, poster pixels, username privacy, transformed text bounds, local fonts, plus six genre light worlds, deterministic film stock and sparse/missing facts. Outputs: ${out}`,
  );
} finally {
  await browser.close();
}
