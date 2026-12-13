// Real production Mini App + API; SDK is mocked at its remote script boundary only.
// Never contacts Telegram, never accepts a production database/URL.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { Client } from "pg";
import { browserAudit } from "../support/browser-audit-support.mjs";
const deps = createRequire(
    process.env.UI_TEST_DEPS
      ? resolve(process.env.UI_TEST_DEPS, "package.json")
      : import.meta.url,
  ),
  { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3120";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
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
const contexts = [],
  users = [],
  movies = [];
let audit;
const q = async (text, p = []) => (await db.query(text, p)).rows;
const signed = (id, start) => {
  const p = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Fixture" }),
    ...(start ? { start_param: `duel_${start}` } : {}),
  });
  const key = createHmac("sha256", "WebAppData")
    .update("isolated-never-use-token")
    .digest();
  p.set(
    "hash",
    createHmac("sha256", key)
      .update(
        [...p]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => `${k}=${v}`)
          .join("\n"),
      )
      .digest("hex"),
  );
  return p.toString();
};
try {
  const make = async (prefix) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    contexts.push(context);
    const stamp = Date.now();
    const r = await context.request.post(base + "/api/auth", {
      data: {
        action: "register",
        email: `mini-${prefix}-${stamp}@example.test`,
        password: "isolated-mini-app-password",
        username: `${prefix}${stamp}`,
      },
    });
    assert.equal(r.status(), 200);
    const user = (await r.json()).user;
    users.push(user.id);
    const tg = 800000000 + user.id;
    await q("update mg_users set telegram_id=$2 where id=$1", [
      user.id,
      String(tg),
    ]);
    await q(
      "insert into mg_telegram_connections(user_id,telegram_id)values($1,$2)",
      [user.id, String(tg)],
    );
    return { context, user, tg };
  };
  const host = await make("MiniHost"),
    guest = await make("MiniGuest");
  await q(
    "insert into mg_friendships(from_id,to_id,status)values($1,$2,'accepted')",
    [host.user.id, guest.user.id],
  );
  for (let i = 0; i < 10; i++) {
    const row = (
      await q(
        "insert into mg_movies(title,original_title,description,category,genre,year,duration,poster,director,country)values($1,$2,$3,'Фильм','Драма',$4,90,'/brand/moviemovie-logo.png',$5,$6)returning id",
        [
          [
            "Альфа",
            "Бета",
            "Гамма",
            "Дельта",
            "Омега",
            "Луна",
            "Космос",
            "Маяк",
            "Волна",
            "Остров",
          ][i],
          `Original ${i}`,
          `Уникальная история Mini App ${i}`,
          1970 + i,
          `Режиссёр ${i}`,
          `Страна ${i}`,
        ],
      )
    )[0];
    movies.push(row.id);
  }
  const install = async (person, start) => {
    const initData = signed(person.tg, start);
    await person.context.route(
      "https://telegram.org/js/telegram-web-app.js",
      (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: `window.Telegram={WebApp:{initData:${JSON.stringify(initData)},colorScheme:'dark',ready(){},expand(){},openLink(url){window.__opened=url},openTelegramLink(url){window.__shared=url},onEvent(){},offEvent(){},BackButton:{show(){},hide(){},onClick(cb){window.__back=cb},offClick(cb){if(window.__back===cb)window.__back=null}}}};`,
        }),
    );
  };
  await install(host);
  const page = await host.context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  audit = await browserAudit(page, "telegram-mini-app");
  const cookieBefore = (await host.context.cookies()).find(
    (c) => c.name === "mg_session",
  )?.value;
  await page.goto(base + "/telegram#tgWebAppData=SHOULD_CLEAR");
  await page.getByRole("navigation", { name: "Разделы Mini App" }).waitFor();
  assert.equal(
    (await host.context.cookies()).find((c) => c.name === "mg_session")?.value,
    cookieBefore,
    "Mini App does not replace website auth cookie",
  );
  await q(
    "insert into mg_notifications(user_id,message,link)values($1,'Уведомление внутри приложения','/friends')",
    [host.user.id],
  );
  await page
    .getByRole("button", { name: "Обновить уведомления", exact: true })
    .click();
  await page
    .getByText("Уведомление внутри приложения", { exact: true })
    .waitFor();
  const notice = page
    .locator(".tma-notices li")
    .filter({ hasText: "Уведомление внутри приложения" });
  await notice.getByRole("button", { name: "Прочитано", exact: true }).click();
  await notice
    .locator("button")
    .filter({ hasText: "Прочитано" })
    .waitFor({ state: "detached" });
  assert.equal(
    (
      await q("select read from mg_notifications where user_id=$1", [
        host.user.id,
      ])
    )[0].read,
    true,
  );
  await page.getByRole("button", { name: "Вопрос дня", exact: true }).click();
  await page.locator(".tma-daily .tma-options button").first().waitFor();
  const daily = (
    await q(
      "select day,question from mg_tg_daily_quizzes order by day desc limit 1",
    )
  )[0];
  const xpBefore = (
    await q("select xp from mg_users where id=$1", [host.user.id])
  )[0].xp;
  await page
    .locator(".tma-daily .tma-options button")
    .nth(daily.question.correct)
    .click();
  await page
    .getByText("+15 XP · результат сохранён", { exact: true })
    .waitFor();
  assert.equal(
    (await q("select xp from mg_users where id=$1", [host.user.id]))[0].xp,
    xpBefore + 15,
  );
  await page.getByRole("button", { name: "Аркада", exact: true }).click();
  await page.locator(".game-card").first().waitFor();
  assert.equal(await page.locator(".game-card").count(), 16);
  await page.locator(".game-card").first().click();
  await page.locator(".arcade-question").waitFor();
  assert.equal(new URL(page.url()).hash, "");
  await page.evaluate(() => window.__back());
  await page.locator(".arcade-exit").waitFor();
  await page
    .getByRole("button", { name: "Продолжить игру", exact: true })
    .click();
  await page.locator(".arcade-exit").waitFor({ state: "detached" });
  for (let i = 0; i < 5; i++) {
    await page.locator(".game-options button").first().click();
    await page.locator(".game-next button").click();
    if (await page.locator(".game-result").count()) break;
  }
  await page.locator(".game-result").waitFor();
  await page.waitForFunction(() =>
    document
      .querySelector(".arcade-save-status")
      ?.textContent.includes("сохранён"),
  );
  assert.equal(
    (
      await q("select count(*)::int n from mg_game_scores where user_id=$1", [
        host.user.id,
      ])
    )[0].n,
    1,
  );
  assert.equal(
    (await q("select xp from mg_users where id=$1", [host.user.id]))[0].xp,
    xpBefore + 15,
  );
  await page
    .getByRole("button", { name: "Закрыть тренировку", exact: true })
    .click();
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  const enabled = page.getByRole("checkbox", {
    name: "Получать уведомления",
    exact: true,
  });
  await enabled.click();
  await page.getByText("Настройки сохранены", { exact: true }).waitFor();
  await page
    .getByRole("checkbox", { name: "Присылать вопрос дня утром", exact: true })
    .click();
  await page.getByText("Настройки сохранены", { exact: true }).waitFor();
  await page
    .getByLabel("Часовой пояс", { exact: true })
    .selectOption("Asia/Yekaterinburg");
  await page.getByLabel("Час доставки", { exact: true }).selectOption("10");
  await page
    .getByRole("button", { name: "Сохранить время", exact: true })
    .click();
  await page.getByText("Время доставки сохранено", { exact: true }).waitFor();
  assert.equal(
    (
      await q(
        "select quiz_timezone from mg_telegram_connections where user_id=$1",
        [host.user.id],
      )
    )[0].quiz_timezone,
    "Asia/Yekaterinburg",
  );
  await page.getByRole("button", { name: "Дуэль", exact: true }).click();
  await page
    .getByRole("button", { name: "Вызвать друга", exact: true })
    .click();
  await page.getByRole("button", { name: "Я готов", exact: true }).waitFor();
  const match = (
    await q(
      "select id,questions from mg_tg_duels where host_id=$1 order by created_at desc limit 1",
      [host.user.id],
    )
  )[0];
  await page
    .getByRole("button", { name: "Отправить другу", exact: true })
    .click();
  assert.match(await page.evaluate(() => window.__shared), /startapp%3Dduel_/);
  await install(guest, match.id);
  const peer = await guest.context.newPage();
  peer.on("pageerror", (e) => errors.push(e.message));
  await peer.goto(base + "/telegram");
  await peer.getByRole("button", { name: "Я готов", exact: true }).waitFor();
  await peer.getByRole("button", { name: "Я готов", exact: true }).click();
  await page.getByRole("button", { name: "Я готов", exact: true }).click();
  await page.getByText(/Общий старт через/).waitFor();
  for (let round = 0; round < 5; round++) {
    await q(
      "update mg_tg_duels set starts_at=now()-($2::int*20+2)*interval '1 second' where id=$1",
      [match.id, round],
    );
    await page
      .getByRole("button", { name: "Обновить матч", exact: true })
      .click();
    await peer
      .getByRole("button", { name: "Обновить матч", exact: true })
      .click();
    await page.locator(".tma-options button").first().waitFor();
    await peer.locator(".tma-options button").first().waitFor();
    await page
      .locator(".tma-options button")
      .nth(match.questions[round].correct)
      .click();
    await page.getByRole("status").filter({ hasText: "Верно!" }).waitFor();
    await peer
      .locator(".tma-options button")
      .nth((match.questions[round].correct + 1) % 4)
      .click();
    await peer.getByRole("status").filter({ hasText: "Не угадал." }).waitFor();
  }
  await q(
    "update mg_tg_duels set starts_at=now()-interval '101 seconds' where id=$1",
    [match.id],
  );
  await page
    .getByRole("button", { name: "Обновить матч", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Этот сеанс за тобой!", exact: true })
    .waitFor();
  await peer
    .getByRole("button", { name: "Обновить матч", exact: true })
    .click();
  await peer
    .getByRole("heading", { name: "Соперник оказался сильнее", exact: true })
    .waitFor();
  assert.equal(
    (
      await q(
        "select count(*)::int n from mg_tg_duel_answers where duel_id=$1",
        [match.id],
      )
    )[0].n,
    10,
  );
  await mkdir("/tmp/mm-mini-screenshots", { recursive: true });
  for (const tab of ["Входящие", "Вопрос дня", "Дуэль", "Настройки"]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    for (const theme of ["dark", "light", "pink", "purple", "yellow"])
      for (const width of [320, 390, 760, 1440]) {
        await page.setViewportSize({ width, height: width < 500 ? 844 : 1100 });
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
          scrollTo(0, 0);
        }, theme);
        const clipped = await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        );
        assert.equal(clipped, false, `${tab}/${theme}/${width}`);
        if (["dark", "light"].includes(theme) && [390, 1440].includes(width))
          await page.screenshot({
            path: `/tmp/mm-mini-screenshots/${["Входящие", "Вопрос дня", "Дуэль", "Настройки"].indexOf(tab)}-${theme}-${width}.png`,
            animations: "disabled",
            fullPage: true,
          });
      }
  }
  assert.equal(
    await page.evaluate(() =>
      Object.values(localStorage).some(
        (v) =>
          typeof v === "string" &&
          (v.includes("eyJ") || v.includes("auth_date=")),
      ),
    ),
    false,
    "no initData or Mini App token in persistent browser storage",
  );
  const outside = await browser.newContext();
  contexts.push(outside);
  await outside.route("https://telegram.org/js/telegram-web-app.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: 'window.Telegram={WebApp:{initData:""}};',
    }),
  );
  const ordinary = await outside.newPage();
  await ordinary.goto(base + "/telegram");
  await ordinary
    .getByRole("heading", {
      name: "Твой профиль. Теперь в Telegram.",
      exact: true,
    })
    .waitFor();
  assert.equal(
    await ordinary
      .getByRole("navigation", { name: "Разделы Mini App" })
      .count(),
    0,
  );
  assert.deepEqual(errors, []);
  await audit.finish();
  console.log(
    "PASS Mini App browser: genuine signed initData API auth with mocked SDK only; preserved cookie, synced read status/daily 15 XP/practice no-XP, 16 modes and real session save, consent/timezone; two accounts/deep-link join/share/five actual duel rounds/results; 4 screens ×5 themes ×4 widths; no persistent credentials; ordinary-browser gate. No Telegram network or production writes.",
  );
} catch (e) {
  await audit?.finish(e);
  throw e;
} finally {
  for (const c of contexts) await c.close();
  await browser.close();
  if (users.length) {
    await q(
      "delete from mg_notifications where user_id=any($1::int[]) or actor_id=any($1::int[])",
      [users],
    );
    await q("delete from mg_game_scores where user_id=any($1::int[])", [users]);
    await q(
      "delete from mg_friendships where from_id=any($1::int[]) or to_id=any($1::int[])",
      [users],
    );
    await q("delete from mg_users where id=any($1::int[])", [users]);
  }
  if (movies.length)
    await q("delete from mg_movies where id=any($1::int[])", [movies]);
  await db.end();
}
