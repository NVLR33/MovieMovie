// Read-only branding smoke test. Run against a local production build.
import assert from "node:assert/strict";
import { waitForAppReady } from "../support/browser-audit-support.mjs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
const deps = createRequire(
  process.env.UI_TEST_DEPS
    ? resolve(process.env.UI_TEST_DEPS, "package.json")
    : import.meta.url,
);
const { chromium: pw } = deps("playwright-core");
const chromium = deps("@sparticuz/chromium").default;
const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await pw.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args.filter(
    (arg) => !["--single-process", "--disable-web-security"].includes(arg),
  ),
  headless: true,
});
const page = await browser.newPage({ reducedMotion: "reduce" });
await page.addInitScript(() => {
  localStorage.setItem("mg_season_mode", "off");
  localStorage.setItem("mg_ambient_canvas", "false");
});
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const shots = process.env.BRAND_SCREENSHOTS || "/tmp/mm-brand-screenshots";
await mkdir(shots, { recursive: true });
try {
  for (const width of [320, 360, 390, 600, 760, 900, 1024, 1182, 1440, 1920]) {
    await page.setViewportSize({ width, height: 960 });
    await page.goto(base);
    await waitForAppReady(page);
    await page
      .locator(".footer-logo .brand-logo")
      .waitFor({ state: "attached" });
    assert.match(await page.title(), /^moviemovie/);
    assert.equal(
      await page
        .locator('meta[property="og:site_name"]')
        .getAttribute("content"),
      "moviemovie",
    );
    assert.match(
      await page.locator('meta[property="og:image"]').getAttribute("content"),
      /\/brand\/moviemovie-social.png$/,
    );
    for (const selector of [".cinema-brand", ".footer-logo"]) {
      const logo = page.locator(`${selector} .brand-logo`);
      await logo.waitFor({ state: "visible" });
      await logo.scrollIntoViewIfNeeded();
      await logo.evaluate((im) => im.decode());
      const dimensions = await logo.evaluate((im) => ({
        w: im.getBoundingClientRect().width,
        h: im.getBoundingClientRect().height,
        nw: im.naturalWidth,
        nh: im.naturalHeight,
        alt: im.alt,
      }));
      assert.equal(dimensions.alt, "moviemovie");
      assert(
        Math.abs(dimensions.w / dimensions.h - 1536 / 1024) < 0.03,
        JSON.stringify(dimensions),
      );
      assert(dimensions.nw > 0 && dimensions.nh > 0);
    }
    for (const theme of ["dark", "light"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      await page.evaluate(() => scrollTo(0, 0));
      const issues = await page.locator(".topbar").evaluate((header) => {
        const issues = [];
        const h = header.getBoundingClientRect();
        const logo = header.querySelector(".brand-logo");
        const r = logo.getBoundingClientRect();
        if (r.height < 50) issues.push("Logo did not gain vertical room");
        if (
          r.top < h.top ||
          r.bottom > h.bottom ||
          r.left < h.left ||
          r.right > h.right
        )
          issues.push("Logo outside header");
        for (
          let ancestor = logo.parentElement;
          ancestor;
          ancestor = ancestor.parentElement
        ) {
          const a = ancestor.getBoundingClientRect(),
            style = getComputedStyle(ancestor);
          if (
            /hidden|clip|scroll|auto/.test(style.overflowY) &&
            (r.top < a.top - 1 || r.bottom > a.bottom + 1)
          )
            issues.push("Vertically clipped by " + ancestor.className);
        }
        const controls = [
          ...header.querySelectorAll(
            ".cinema-brand,.cinema-explore,.cinema-spaces,.top-search,.top-actions",
          ),
        ].filter((el) => el.checkVisibility());
        for (let i = 0; i < controls.length; i++) {
          const a = controls[i].getBoundingClientRect();
          if (
            a.left < h.left - 1 ||
            a.right > h.right + 1 ||
            a.top < h.top - 1 ||
            a.bottom > h.bottom + 1
          )
            issues.push("Control outside header: " + controls[i].className);
          for (let j = i + 1; j < controls.length; j++) {
            const b = controls[j].getBoundingClientRect();
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              issues.push(
                "Overlapping controls: " +
                  controls[i].className +
                  " / " +
                  controls[j].className +
                  " " +
                  JSON.stringify({
                    a: {
                      left: a.left,
                      right: a.right,
                      top: a.top,
                      bottom: a.bottom,
                    },
                    b: {
                      left: b.left,
                      right: b.right,
                      top: b.top,
                      bottom: b.bottom,
                    },
                  }),
              );
          }
        }
        return issues;
      });
      assert.deepEqual(issues, [], `Header logo ${theme}/${width}`);
      if ([320, 390, 1440].includes(width))
        await page
          .locator(".topbar")
          .screenshot({ path: `${shots}/header-${theme}-${width}.png` });
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `horizontal overflow at ${width}`,
    );
    await page.evaluate(() => scrollTo(0, 0));
    const wrongCase = await page.evaluate(() => {
      const result = [],
        walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode,
          el = text.parentElement;
        if (
          !el ||
          !el.checkVisibility() ||
          ["SCRIPT", "STYLE"].includes(el.tagName)
        )
          continue;
        if (/moviego|movie-go|MovieMovie|MOVIEMOVIE/.test(text.textContent))
          result.push(text.textContent);
        if (
          text.textContent.includes("moviemovie") &&
          getComputedStyle(el).textTransform === "uppercase"
        )
          result.push(`CSS uppercase: ${text.textContent}`);
      }
      return result;
    });
    assert.deepEqual(wrongCase, [], `brand casing at ${width}`);
    if (width === 1440 || width === 390)
      await page.screenshot({ path: `${shots}/home-${width}.png` });
    await page.evaluate(
      () => (document.documentElement.dataset.theme = "light"),
    );
    await page.screenshot({ path: `${shots}/light-${width}.png` });
  }
  for (const path of [
    "/favicon.ico",
    "/icon.png",
    "/apple-icon.png",
    "/brand/moviemovie-social.png",
  ]) {
    const response = await page.request.get(`${base}${path}`);
    assert.equal(response.status(), 200, path);
    assert((await response.body()).length > 1000, path);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: uncropped full-height logo, header bounds/non-overlap in 10 widths and 2 themes, lowercase rendered branding, metadata and icons; no runtime errors.",
  );
} finally {
  await browser.close();
}
