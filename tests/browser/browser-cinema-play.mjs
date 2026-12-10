// Real production app and a marker-guarded disposable local database only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { Client } from "pg";
import { chooseTheme } from "../integration/settings-controls.mjs";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
assert.equal(
  new URL(process.env.AUDIT_DATABASE_URL).searchParams.get("host"),
  "/tmp/mm-audit-pg",
);
const db = new Client({ connectionString: process.env.AUDIT_DATABASE_URL });
await db.connect();
assert.equal(
  (await db.query("select value from mm_audit_fixture where key='isolated'"))
    .rows[0]?.value,
  "yes",
);
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !["--single-process", "--disable-web-security"].includes(a),
  ),
  headless: true,
});
const users = [],
  films = [],
  challengeIds = [],
  shots = "/tmp/mm-play-screenshots";
await mkdir(shots, { recursive: true });
try {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    }),
    guest = await browser.newContext({
      viewport: { width: 390, height: 900 },
      reducedMotion: "reduce",
    });
  for (const ctx of [context, guest])
    await ctx.addInitScript(() => {
      localStorage.setItem("mg_season_mode", "off");
      localStorage.setItem("mg_ambient_canvas", "false");
    });
  const stamp = Date.now();
  const signup = await context.request.post(base + "/api/auth", {
    data: {
      action: "register",
      email: `practice-${stamp}@example.test`,
      username: "Practice" + stamp,
      password: "isolated-cinema-play-password",
    },
  });
  assert.equal(signup.status(), 200);
  const me = (await signup.json()).user;
  users.push(me.id);
  const names = [
    "Альфа",
    "Бета",
    "Гамма",
    "Дельта",
    "Эпсилон",
    "Зета",
    "Эта",
    "Тета",
    "Йота",
    "Каппа",
    "Лямбда",
    "Омикрон",
    "Сигма",
    "Омега",
    "Новая эра",
    "Луна",
    "Пламя",
    "Маяк",
    "Волна",
    "Остров",
    "Космос",
    "Небо",
    "Земля",
    "Солнце",
  ];
  for (let i = 0; i < 24; i++) {
    const id = (
      await db.query(
        "insert into mg_movies(title,original_title,description,category,genre,year,duration,poster,director,country)values($1,$2,$3,$4,$5,$6,$7,'/brand/moviemovie-logo.png',$8,$9)returning id",
        [
          names[i],
          "Original " + i + " " + stamp,
          "Уникальная история для тренировки " + i,
          [
            "Фильм",
            "Сериал",
            "Аниме-сериал",
            "Мультфильм",
            "Мультсериал",
            "Аниме-фильм",
          ][i % 6],
          ["Драма", "Комедия", "Триллер", "Фантастика"][Math.floor(i / 6)],
          1940 + i,
          80 + i * 5,
          "Режиссёр " + i,
          "Страна " + i,
        ],
      )
    ).rows[0].id;
    films.push(id);
    await db.query(
      "insert into mg_ratings(user_id,movie_id,value)values($1,$2,$3)",
      [me.id, id, 1 + i / 3],
    );
  }
  await db.query(
    "insert into mg_watches(user_id,movie_id,watched_at)values($1,$2,now()-interval '4 days')",
    [me.id, films[0]],
  );
  // Seed the full calendar only for this suite, then let the real watch action award completion.
  const currentMonth = new Date().getUTCMonth() + 1;
  for (let month = 1; month <= 12; month++)
    challengeIds.push(
      (
        await db.query(
          "insert into mg_challenges(title,description,month,filter_genre,filter_category,target,xp_reward,icon)values($1,'Посмотри три фильма в жанре драма.',$2,'Драма','Фильм',3,300,'🎬')returning id",
          ["Драматургия месяца " + month, month],
        )
      ).rows[0].id,
    );
  challengeIds.push(
    (
      await db.query(
        "insert into mg_challenges(title,description,month,target,xp_reward,icon)values('Первый сеанс месяца','Посмотри одну историю в этом месяце.',$1,1,100,'✦')returning id",
        [currentMonth],
      )
    ).rows[0].id,
  );
  assert.equal(
    (
      await context.request.post(base + "/api/action", {
        data: { action: "watch", movieId: films[6] },
      })
    ).status(),
    200,
  );
  const awarded = (
    await db.query("select xp from mg_users where id=$1", [me.id])
  ).rows[0].xp;
  assert.equal(
    (
      await context.request.post(base + "/api/action", {
        data: { action: "watch", movieId: films[6] },
      })
    ).status(),
    200,
  );
  assert.equal(
    (await db.query("select xp from mg_users where id=$1", [me.id])).rows[0].xp,
    awarded,
    "A repeated watch must not re-award a challenge",
  );
  const completed = (
    await db.query(
      "select completed,reward_claimed from mg_challenge_progress where user_id=$1 and challenge_id=$2",
      [me.id, challengeIds.at(-1)],
    )
  ).rows[0];
  assert(completed.completed && completed.reward_claimed);
  const page = await context.newPage(),
    anon = await guest.newPage(),
    errors = [];
  let gamePosts = 0,
    guestPosts = 0;
  for (const p of [page, anon])
    p.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      r.url().endsWith("/api/action") &&
      r.method() === "POST" &&
      r.postDataJSON()?.action === "game"
    )
      gamePosts++;
  });
  anon.on("request", (r) => {
    if (r.url().endsWith("/api/action") && r.method() === "POST") guestPosts++;
  });
  async function load(p, path, selector) {
    assert.equal((await p.goto(base + path)).status(), 200);
    // Games are SSR-rendered before the authenticated/fixture data refresh settles.
    await p.locator('.app-shell[data-hud-busy="false"]').waitFor();
    await p.locator(selector).first().waitFor();
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  }
  async function finish(p) {
    for (let i = 0; i < 5; i++) {
      const options = p.locator(".game-options button");
      if (await options.count()) {
        assert([3, 4].includes(await options.count()));
        await options.first().click();
      } else
        await p
          .getByRole("button", { name: "Не знаю — узнать ответ", exact: true })
          .click();
      const next = p.locator(".game-next button");
      if ((await next.innerText()).includes("Результат"))
        await next.evaluate((el) => {
          el.click();
          el.click();
        });
      else await next.click();
      if (await p.locator(".game-result").count()) break;
    }
    await p.locator(".game-result").waitFor();
    await p.waitForFunction(
      () =>
        !document
          .querySelector(".arcade-save-status")
          ?.textContent.includes("Сохраняем"),
    );
  }
  await load(anon, "/games", ".game-card");
  assert.equal(await anon.locator(".game-card").count(), 16);
  await anon.locator(".game-card").first().click();
  await finish(anon);
  assert.equal(guestPosts, 0);
  assert.match(await anon.locator(".game-result").innerText(), /Войди/);
  await anon.keyboard.press("Escape");
  assert.equal(await anon.locator("dialog[open]").count(), 0);
  await load(anon, "/achievements", ".gate");
  assert.match(await anon.locator("main").innerText(), /Войти/);
  await load(anon, "/challenges", ".gate");
  // Insufficient catalog: explicit status, not a malformed round or fabricated answer.
  await guest.route(/\/api\/(data|pulse)(?:\?|$)/, async (r) => {
    const response = await r.fetch();
    const data = await response.json();
    data.films = data.films.slice(0, 2);
    await r.fulfill({ response, json: data });
  });
  await load(anon, "/games", ".game-card");
  await anon.locator(".game-card").first().click();
  await anon
    .getByRole("alert")
    .filter({ hasText: "недостаточно данных" })
    .waitFor()
    .catch(async (e) => {
      await anon.screenshot({ path: shots + "/debug-shortage.png" });
      console.log(await anon.locator("main").innerText());
      throw e;
    });
  assert.equal(await anon.locator(".game-options").count(), 0);
  await guest.unroute(/\/api\/(data|pulse)(?:\?|$)/);
  await load(page, "/games", ".game-card");
  const initial = await (await context.request.get(base + "/api/data")).json();
  const xp = initial.user.xp;
  await page.getByRole("button", { name: "Знать детали", exact: true }).click();
  assert.equal(await page.locator(".game-card").count(), 6);
  await page.getByRole("button", { name: "Все игры", exact: true }).click();
  await page.getByRole("textbox", { name: "Найти игру" }).fill("хроно");
  assert.equal(await page.locator(".game-card").count(), 2);
  await page.getByRole("textbox", { name: "Найти игру" }).fill("НЕТ_ТАКОЙ");
  assert.equal(await page.locator(".game-card").count(), 0);
  await page
    .getByRole("button", { name: "Показать все игры", exact: true })
    .click();
  // Exercise the actual mechanics using the visible catalogue clues, never a test-only answer backdoor.
  const normal = (value) =>
    value
      .normalize("NFKC")
      .toLocaleUpperCase("ru-RU")
      .replace(/Ё/g, "Е")
      .replace(/[^А-ЯA-Z0-9]/g, "");
  const signature = (value) => [...normal(value)].sort().join("");
  await load(anon, "/games", ".game-card");
  const catalogue = (await (await guest.request.get(base + "/api/data")).json())
    .films;
  const byClue = async () => {
    const clue = await anon.locator(".arcade-board-note").innerText();
    const film = catalogue.find(
      (f) =>
        clue.includes(String(f.year)) &&
        clue.includes(f.category) &&
        clue.includes(f.genre),
    );
    assert(film, `a real visible clue identifies the fixture: ${clue}`);
    return film;
  };
  for (const mode of [
    "wordle",
    "hangman",
    "anagram",
    "chrono",
    "higher",
    "connections",
    "poster",
  ]) {
    await anon.locator(`[data-game-mode="${mode}"]`).click();
    await anon.locator(".arcade-question").waitFor();
    // The same native dialog supports narrow/short screens without horizontal clipping.
    for (const [width, height] of [
      [320, 480],
      [390, 844],
      [760, 900],
      [1024, 800],
      [1440, 1000],
    ]) {
      await anon.setViewportSize({ width, height });
      const bounds = await anon.locator(".arcade-dialog").evaluate((root) => ({
        fits: root.scrollWidth <= root.clientWidth + 1,
        buttons: [...root.querySelectorAll(".arcade-question button")].every(
          (el) => {
            const b = el.getBoundingClientRect(),
              r = root.getBoundingClientRect();
            return b.left >= r.left - 1 && b.right <= r.right + 1;
          },
        ),
      }));
      assert(
        bounds.fits && bounds.buttons,
        `${mode}/${width}: board and controls fit`,
      );
      if ([390, 1440].includes(width))
        await anon.locator(".arcade-dialog").screenshot({
          path: `${shots}/arcade-${mode}-${width}.png`,
          animations: "disabled",
        });
    }
    await anon.setViewportSize({ width: 390, height: 844 });
    if (mode === "wordle") {
      const film = await byClue(),
        input = anon.getByRole("textbox", {
          name: "Название из каталога",
          exact: true,
        });
      await input.fill("!");
      await input.press("Enter");
      assert.match(
        await anon.locator(".arcade-inline-status").innerText(),
        /должно быть/,
      );
      assert.equal(
        await anon.locator(".arcade-word-row [data-mark]").count(),
        0,
        "invalid length never consumes a guess",
      );
      await input.fill(film.title.slice(0, 1));
      await anon.keyboard.press("Escape");
      await anon.locator(".arcade-exit").waitFor();
      await anon.keyboard.press("Escape");
      assert.equal(
        await input.inputValue(),
        film.title.slice(0, 1),
        "cancel exit preserves the mounted board and typed draft",
      );
      await input.fill(film.title);
      await input.press("Enter");
      await anon.locator(".arcade-feedback.is-correct").waitFor();
      assert.equal(
        await anon
          .locator(".arcade-word-row")
          .first()
          .locator('[data-mark="exact"]')
          .count(),
        normal(film.title).length,
      );
    } else if (mode === "hangman") {
      const film = await byClue(),
        letters = normal(film.title);
      const keys = await anon
          .locator(".arcade-keyboard button")
          .allTextContents(),
        wrong = keys.find((ch) => !letters.includes(ch));
      if (wrong) {
        await anon
          .locator(".arcade-question h3")
          .dispatchEvent("keydown", { key: wrong, bubbles: true });
        const before = await anon.locator(".arcade-inline-status").innerText();
        await anon
          .locator(".arcade-question h3")
          .dispatchEvent("keydown", { key: wrong, bubbles: true });
        assert.equal(
          await anon.locator(".arcade-inline-status").innerText(),
          before,
          "repeated letter is not another mistake",
        );
      }
      await anon
        .getByRole("button", { name: "Подсказка", exact: true })
        .click();
      for (const ch of new Set(letters)) {
        const key = anon
          .locator(".arcade-keyboard")
          .getByRole("button", { name: ch, exact: true });
        if (await key.isEnabled()) await key.click();
      }
      await anon.locator(".arcade-feedback.is-correct").waitFor();
      assert.match(
        await anon.locator(".arcade-feedback").innerText(),
        /с подсказкой/,
      );
    } else if (mode === "anagram") {
      const bag = (
        await anon.locator(".arcade-tile-bank button").allTextContents()
      ).join("");
      const film = catalogue.find((f) => signature(f.title) === signature(bag));
      assert(film);
      const chars = normal(film.title);
      for (const ch of chars) {
        const tile = anon
          .locator(".arcade-tile-bank button:enabled")
          .filter({ hasText: new RegExp(`^${ch}$`) })
          .first();
        await tile.click();
      }
      await anon
        .getByRole("button", { name: "Проверить", exact: true })
        .click();
      await anon.locator(".arcade-feedback.is-correct").waitFor();
    } else if (mode === "chrono") {
      const titles = await anon
        .locator(".arcade-timeline li > b")
        .allTextContents();
      const sorted = titles
        .map((title) => catalogue.find((f) => f.title === title))
        .sort((a, b) => a.year - b.year);
      for (let i = 0; i < sorted.length; i++) {
        let order = await anon
            .locator(".arcade-timeline li > b")
            .allTextContents(),
          position = order.indexOf(sorted[i].title);
        while (position > i) {
          await anon
            .getByRole("button", {
              name: `Поднять «${sorted[i].title}»`,
              exact: true,
            })
            .click();
          position--;
        }
      }
      await anon
        .getByRole("button", { name: "Проверить хронологию", exact: true })
        .click();
      await anon.locator(".arcade-feedback.is-correct").waitFor();
    } else if (mode === "higher") {
      assert.deepEqual(
        await anon.locator(".arcade-hidden-rating").allTextContents(),
        ["?", "?"],
      );
      const titles = await anon
        .locator(".arcade-duel-label b")
        .allTextContents();
      const winner = titles
        .map((title) => catalogue.find((f) => f.title === title))
        .sort((a, b) => b.rating - a.rating)[0];
      await anon
        .getByRole("button", { name: `Выбрать «${winner.title}»`, exact: true })
        .click();
      await anon.locator(".arcade-feedback.is-correct").waitFor();
      assert(
        !(
          await anon.locator(".arcade-hidden-rating").allTextContents()
        ).includes("?"),
      );
    } else if (mode === "connections") {
      const clue = await anon.locator(".arcade-board-note").innerText(),
        labels = clue.split(" · ")[0].split(" / "),
        size = Number(clue.match(/по (\d+)/)[1]);
      for (const label of labels) {
        const titles = await anon
          .locator(".arcade-group-grid button")
          .allTextContents();
        const matching = titles.filter((title) =>
          catalogue
            .find((f) => f.title === title)
            .genre.toLowerCase()
            .split(",")
            .map((v) => v.trim())
            .includes(label),
        );
        assert.equal(matching.length, size);
        for (const name of matching)
          await anon
            .locator(".arcade-group-grid")
            .getByRole("button", { name, exact: true })
            .click();
        await anon
          .getByRole("button", { name: new RegExp(`Проверить группу`) })
          .click();
      }
      await anon.locator(".arcade-feedback.is-correct").waitFor();
      assert.equal(await anon.locator(".arcade-found-group").count(), 2);
    } else if (mode === "poster") {
      assert.equal(
        await anon
          .locator(".arcade-mystery-poster")
          .getAttribute("data-revealed"),
        null,
      );
      await anon
        .getByRole("button", { name: "Проявить постер", exact: true })
        .click();
      assert.equal(
        await anon
          .locator(".arcade-mystery-poster")
          .getAttribute("data-revealed"),
        "true",
      );
      await anon.locator(".arcade-choices button").first().click();
      await anon.locator(".arcade-feedback").waitFor();
    }
    await anon.locator(".arcade-feedback button").focus();
    await anon.keyboard.press("Escape");
    await anon
      .getByRole("button", { name: "Выйти без сохранения", exact: true })
      .click();
  }
  assert.equal(
    guestPosts,
    0,
    "interactive guest mechanics never write a practice score or claim XP",
  );
  // Every mode uses its own board. Completed practice writes once; no client XP.
  for (let mode = 0; mode < 16; mode++) {
    const launcher = page.locator(".game-card").nth(mode);
    await launcher.click();
    await page.locator("dialog[open]").waitFor();
    if (mode === 0) {
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        assert(
          await page.evaluate(
            () => !!document.activeElement?.closest("dialog"),
          ),
        );
      }
      await page.keyboard.press("Shift+Tab");
    }
    if (mode === 0) {
      await page.setViewportSize({ width: 390, height: 900 });
      await page.screenshot({ path: shots + "/practice-dialog-mobile.png" });
      await page.setViewportSize({ width: 1440, height: 1000 });
    }
    await finish(page);
    assert.match(
      await page.locator(".game-result").innerText(),
      /Результат сохранён/,
    );
    await page.keyboard.press("Escape");
    assert(
      await launcher.evaluate((el) => document.activeElement === el),
      "Dialog restores focus to its launcher",
    );
  }
  assert.equal(gamePosts, 16);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mg_game_scores where user_id=$1",
        [me.id],
      )
    ).rows[0].n,
    16,
  );
  assert.equal(
    (await (await context.request.get(base + "/api/data")).json()).user.xp,
    xp,
  );
  // Device records survive reloads, remain account-scoped, and reviewing mistakes writes nothing.
  const recordsBefore = await page.evaluate(
    (id) => JSON.parse(localStorage.getItem(`mg_arcade_v2:${id}`)),
    me.id,
  );
  assert.equal(Object.keys(recordsBefore).length, 16);
  await page.reload();
  await page.locator('.app-shell[data-hud-busy="false"]').waitFor();
  assert.match(
    await page.locator('[data-game-mode="story"]').innerText(),
    /Личный максимум/,
  );
  await page.locator('[data-game-mode="story"]').click();
  for (let i = 0; i < 5; i++) {
    await page
      .getByRole("button", { name: "Не знаю — узнать ответ", exact: true })
      .click();
    await page.locator(".game-next button").click();
    if (await page.locator(".game-result").count()) break;
  }
  await page
    .getByRole("status")
    .filter({ hasText: "Результат сохранён." })
    .waitFor();
  const writesBeforeReview = gamePosts;
  const recordsAfterPlay = await page.evaluate(
    (id) => JSON.parse(localStorage.getItem(`mg_arcade_v2:${id}`)),
    me.id,
  );
  assert.equal(recordsAfterPlay.story.played, recordsBefore.story.played + 1);
  await page.getByRole("button", { name: /Разобрать ошибки/ }).click();
  await finish(page);
  assert.match(
    await page.locator(".arcade-save-status").innerText(),
    /новая запись.*не создаётся/,
  );
  assert.equal(gamePosts, writesBeforeReview);
  assert.deepEqual(
    await page.evaluate(
      (id) => JSON.parse(localStorage.getItem(`mg_arcade_v2:${id}`)),
      me.id,
    ),
    recordsAfterPlay,
  );
  await page.keyboard.press("Escape");
  // Save failure stays actionable; retry writes exactly once.
  let fail = true;
  await context.route("**/api/action", (r) => {
    if (r.request().postDataJSON()?.action === "game" && fail) {
      fail = false;
      return r.fulfill({
        status: 503,
        json: { error: "Isolated save failure" },
      });
    }
    return r.continue();
  });
  await page.locator(".game-card").first().click();
  await finish(page);
  assert.match(await page.locator(".game-result").innerText(), /не сохранён/);
  await page
    .getByRole("button", { name: "Повторить сохранение", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Результат сохранён." })
    .waitFor();
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from mg_game_scores where user_id=$1",
        [me.id],
      )
    ).rows[0].n,
    18,
  );
  await page.keyboard.press("Escape");
  await context.unroute("**/api/action");
  await load(page, "/achievements", ".achievement-card");
  await page
    .getByRole("button", { name: "Рассмотреть достижение", exact: false })
    .click();
  await page.waitForFunction(() =>
    document.activeElement?.matches("article.achievement-card.expanded"),
  );
  await page
    .getByRole("button", { name: "Сбросить фильтры", exact: true })
    .click();
  const count = await page.locator(".achievement-card").count();
  assert.equal(count, 33);
  const reveal = page.getByRole("button", {
    name: "Открыть награду: Первый кадр · Бронза",
    exact: true,
  });
  await reveal.click();
  assert.equal(
    await page.evaluate(
      (id) => localStorage.getItem(`mg_achievement_reveal:${id}:watch:1`),
      me.id,
    ),
    "1",
  );
  await page
    .getByRole("textbox", { name: "Найти достижение" })
    .fill("Первый кадр");
  assert.equal(await page.locator(".achievement-card").count(), 1);
  await page
    .getByRole("button", {
      name: "Уровни достижения: Первый кадр",
      exact: true,
    })
    .click();
  assert.equal(await page.locator(".ach-tier-row").count(), 4);
  assert.match(
    await page.locator(".ach-tiers-detail").innerText(),
    /Бронза[\s\S]*Серебро[\s\S]*Золото[\s\S]*Платина/,
  );
  await page
    .getByRole("combobox", { name: "Состояние достижения" })
    .selectOption("locked");
  assert.equal(await page.locator(".achievement-card").count(), 0);
  await page
    .getByRole("button", { name: "Сбросить фильтры", exact: true })
    .click();
  assert.equal(await page.locator(".achievement-card").count(), count);
  await page
    .getByRole("textbox", { name: "Найти достижение" })
    .fill("археолог");
  await page.getByRole("button", { name: /Уровни достижения:/ }).click();
  await page
    .locator(".ach-detail")
    .getByRole("button", { name: "Открыть каталог", exact: false })
    .click();
  await page.waitForURL(/category=.*year=before1960/);
  await load(page, "/achievements", ".achievement-card");
  assert.equal(
    await page
      .getByRole("button", {
        name: "Первый кадр · Бронза: оформление открыто",
        exact: true,
      })
      .count(),
    1,
  );
  await load(page, "/challenges", ".challenge-month-tab");
  const snapshot = await (await context.request.get(base + "/api/data")).json();
  assert(snapshot.challenges.some((c) => c.completed));
  assert(snapshot.challenges.some((c) => !c.completed && c.current));
  for (let m = 1; m <= 12; m++) {
    assert(snapshot.challenges.some((c) => c.month === m));
    await page
      .locator(".challenge-month-tab")
      .nth(m - 1)
      .click();
    assert.equal(
      await page.locator(".challenge-month-tab[aria-pressed=true]").count(),
      1,
    );
    assert.equal(
      await page.locator(".challenge-card").count(),
      snapshot.challenges.filter((c) => c.month === m).length,
    );
  }
  const month = new Date().getUTCMonth() + 1;
  await page
    .locator(".challenge-month-tab")
    .nth(month - 1)
    .click();
  await page.getByRole("button", { name: "Выполнены", exact: true }).click();
  assert.equal(
    await page.locator(".challenge-card").count(),
    snapshot.challenges.filter((c) => c.month === month && c.completed).length,
  );
  await page
    .getByRole("button", { name: "Все испытания", exact: true })
    .click();
  if (await page.locator(".challenge-catalog-link").count()) {
    await page.locator(".challenge-catalog-link").first().click();
    await page.waitForURL(/\/catalog\?genre=.*category=/);
  }
  for (const [path, selector] of [
    ["/games", ".cinema-games"],
    ["/achievements", ".cinema-achievements"],
    ["/challenges", ".cinema-challenges"],
  ]) {
    await load(page, path, selector);
    for (const theme of [
      "Тёмная",
      "Светлая",
      "Розовая",
      "Фиолетовая",
      "Жёлтая",
    ]) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await chooseTheme(page, theme);
      for (const width of [320, 360, 390, 600, 760, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.evaluate(() => {
          document.activeElement?.blur();
          window.scrollTo(0, 0);
        });
        const geometry = await page.locator(selector).evaluate((el) => ({
          root: document.documentElement.scrollWidth,
          viewport: innerWidth,
          bad: [
            ...el.querySelectorAll(
              "button,input,select,article,aside,h1,h2,h3",
            ),
          ]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return (
                r.width &&
                e.getClientRects().length &&
                (r.left < -1 || r.right > innerWidth + 1)
              );
            })
            .map((e) => e.className || e.tagName),
        }));
        assert(
          geometry.root <= width + 1,
          `${path} ${theme}/${width}: page overflow ${JSON.stringify(geometry)}`,
        );
        assert.deepEqual(
          geometry.bad,
          [],
          `${path} ${theme}/${width}: clipped controls`,
        );
        if (path === "/challenges") {
          assert.equal(
            await page.locator(".challenge-month-tab:visible").count(),
            12,
          );
          assert.equal(
            await page.locator(".challenge-month-tabs").evaluate(
              (el) =>
                [...el.children].filter((child) => {
                  const c = child.getBoundingClientRect(),
                    p = el.getBoundingClientRect();
                  return c.left < p.left - 1 || c.right > p.right + 1;
                }).length,
            ),
            0,
          );
        }
        if (
          ["Тёмная", "Светлая"].includes(theme) &&
          [390, 1440].includes(width)
        ) {
          await page.screenshot({
            path: `${shots}/${path.slice(1)}-${theme === "Тёмная" ? "dark" : "light"}-${width}.png`,
          });
          const panel =
            path === "/games"
              ? ".practice-library"
              : path === "/achievements"
                ? ".achievement-library"
                : ".challenge-calendar";
          await page
            .locator(panel)
            .evaluate((el) =>
              el.scrollIntoView({ behavior: "instant", block: "start" }),
            );
          await page.screenshot({
            path: `${shots}/${path.slice(1)}-workspace-${theme === "Тёмная" ? "dark" : "light"}-${width}.png`,
          });
        }
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS cinema play: all16 modes with seven board types, real letter input/duplicate safety/anagram tiles/timeline moves/duel ratings/two solved groups/poster reveal, 7 boards ×5 sizes, lossless exit confirmation, non-repeating bounded sessions; guest gates/shortage; real practice writes, guarded double-submit, persisted account-scoped device records, non-writing mistake review, retry and no XP; achievement filters/4tiers/reveal/catalog; all12 challenge months/status/catalog; 5themes ×8widths ×3pages without horizontal clipping.",
  );
} finally {
  await browser.close();
  if (users.length) {
    for (const table of [
      "mg_game_scores",
      "mg_hidden_achievement_awards",
      "mg_hidden_achievement_events",
      "mg_challenge_progress",
      "mg_ratings",
      "mg_watches",
    ])
      await db.query(`delete from ${table} where user_id=any($1::int[])`, [
        users,
      ]);
    await db.query(
      "delete from mg_notifications where user_id=any($1::int[]) or actor_id=any($1::int[])",
      [users],
    );
  }
  if (challengeIds.length) {
    await db.query(
      "delete from mg_challenge_progress where challenge_id=any($1::int[])",
      [challengeIds],
    );
    await db.query("delete from mg_challenges where id=any($1::int[])", [
      challengeIds,
    ]);
  }
  if (films.length)
    await db.query("delete from mg_movies where id=any($1::int[])", [films]);
  if (users.length)
    await db.query("delete from mg_users where id=any($1::int[])", [users]);
  await db.end();
}
