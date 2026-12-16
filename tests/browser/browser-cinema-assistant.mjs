// Retirement regression on the real production build; read-only and no fixture writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { waitForAppReady } from "../support/browser-audit-support.mjs";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core"),
  chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3130";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (a) => !["--single-process", "--disable-web-security"].includes(a),
  ),
  headless: true,
});
try {
  const page = await browser.newPage({ reducedMotion: "reduce" }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ["/", "/discover"]) {
      await page.goto(base + path);
      await waitForAppReady(page);
      assert.equal(
        await page.locator('.cinema-assistant, a[href="/assistant"]').count(),
        0,
      );
      await page.locator(".cinema-explore").click();
      const dialog = page.locator("dialog.cinema-navigation-dialog");
      await dialog.waitFor();
      assert.equal(await dialog.locator('a[href="/assistant"]').count(), 0);
      assert.equal(await dialog.locator('a[href="/catalog"]').count(), 1);
      await page.keyboard.press("Escape");
    }
    await page.goto(base + "/assistant");
    assert.equal(new URL(page.url()).pathname, "/catalog");
    await waitForAppReady(page);
    await page.locator(".catalog-workspace").waitFor();
  }
  for (const action of ["query", "confirm"]) {
    const response = await page.request.post(base + "/api/cinema-assistant", {
      data: { action, text: "фильмы о космосе", id: "f".repeat(32) },
    });
    assert.equal(response.status(), 410);
    assert.match((await response.json()).error, /отключён/);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS retired cinema assistant: no home/discover/menu entry at mobile and desktop widths; old URL redirects to the working catalog; stale query/confirm API returns 410. No writes.",
  );
} finally {
  await browser.close();
}
