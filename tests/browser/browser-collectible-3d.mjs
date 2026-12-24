// Real procedural WebGL + real player component in an isolated harness. Rutube is MOCKED.
// This verifies the adapter boundary, never claims a live provider session was tested.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve, basename } from "node:path";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { build } from "esbuild";
const deps = createRequire(
    process.env.UI_TEST_DEPS
      ? resolve(process.env.UI_TEST_DEPS, "package.json")
      : import.meta.url,
  ),
  { chromium } = deps("playwright-core"),
  executable = deps("@sparticuz/chromium").default;
const expansionSpecs = [
  { id: "last-take", name: "Последний дубль" },
  { id: "midnight-screen", name: "После полуночи" },
  { id: "star-courier", name: "Звёздный курьер" },
  { id: "quiet-harbor", name: "Тихая гавань" },
  { id: "sky-castle", name: "Замок за облаками" },
  { id: "above-credits", name: "Выше титров" },
].map((spec) => ({
  ...spec,
  key: spec.id,
  label: `3D-статуэтка «${spec.name}»`,
}));
const { outputFiles } = await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client';import {useState} from 'react';import CollectibleFigurine from './src/components/profile/collectible-figurine';import MaterialPlayer from './src/components/movie/material-player';import CinemaCollection from './src/components/profile/cinema-collection';function Fixture(){const [open,setOpen]=useState(false);const [id,setId]=useState("golden-projector");return <><button onClick={()=>{setId("golden-projector");setOpen(!open)}}>{open?'Close figure':'Open figure'}</button><button onClick={()=>{setId("neon-pursuit");setOpen(true)}}>Open coupe</button><button onClick={()=>{setId("orbital-relic");setOpen(true)}}>Open relic</button><button onClick={()=>{setId("first-ticket");setOpen(true)}}>Open seat</button>{open&&<div className="figure-fixture"><CollectibleFigurine key={id} id={id}/></div>}<MaterialPlayer title="Private test title" url="https://rutube.ru/video/0123456789abcdef0123456789abcdef/?p=privateSignedKey"/><CinemaCollection userId={1}/></>;}createRoot(document.getElementById('root')).render(<Fixture/>);`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  splitting: true,
  format: "esm",
  outdir: "virtual",
  write: false,
  platform: "browser",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const files = new Map(
  outputFiles.map((file) => ["/" + basename(file.path), file.text]),
);
const css =
  (await readFile("src/components/profile/cinema-collection.css", "utf8")) +
  (await readFile("src/components/movie/material-player.css", "utf8"));
const server = createServer(async (req, res) => {
  if (files.has(req.url)) {
    res.writeHead(200, { "Content-Type": "application/javascript" });
    res.end(files.get(req.url));
    return;
  }
  if (req.url === "/api/collectibles") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        awards: [],
        progress: Object.fromEntries(
          [
            "first-ticket",
            "neon-pursuit",
            "orbital-relic",
            "golden-projector",
            ...expansionSpecs.map((spec) => spec.id),
          ].map((id) => [id, { current: 0, target: 20, eligible: false }]),
        ),
      }),
    );
    return;
  }
  if (/^\/images\/collectibles\/[a-z-]+\.webp$/.test(req.url)) {
    res.writeHead(200, { "Content-Type": "image/webp" });
    res.end(await readFile("public" + req.url));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(
    `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>:root{--text:#eee;--muted:#b1a6bc;--surface:#15121d;--border:#ffffff30;--accent:#e9c978;}*{box-sizing:border-box}body{margin:20px;background:#090a13;color:#eee;font-family:Arial}button{min-height:36px;padding:8px;border:1px solid #ffffff50;border-radius:8px;background:#211e2a;color:#eee;cursor:pointer}.figure-fixture{max-width:460px;border:1px solid #d3bd8d60;border-radius:24px;margin:20px 0;background:radial-gradient(ellipse at 40% 20%,#33243f,#090d18);padding:20px 10px}${css}</style><div id="root"></div><script type="module" src="/stdin.js"></script>`,
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({
    executablePath: await executable.executablePath(),
    args: [
      ...executable.args.filter(
        (a) => !["--single-process", "--disable-web-security"].includes(a),
      ),
      "--enable-unsafe-swiftshader",
    ],
    headless: true,
  });
  const context = await browser.newContext({
      viewport: { width: 1100, height: 1000 },
      reducedMotion: "no-preference",
      acceptDownloads: true,
    }),
    page = await context.newPage(),
    errors = [],
    remote = [],
    requested = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    requested.push(r.url());
    if (r.url().includes("/api/")) {
      assert.equal(new URL(r.url()).pathname, "/api/collectibles");
      assert.equal(
        r.method(),
        "GET",
        "preview never writes awards or viewing history",
      );
    }
  });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    remote.push(url);
    if (url.startsWith("https://rutube.ru/play/embed/"))
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><p>Mock Rutube provider, no real video</p><script>window.received=[];addEventListener("message",event=>received.push(event.data));</script>',
      });
    return route.abort();
  });
  await page.goto(base);
  assert.equal(await page.locator("canvas").count(), 0);
  assert.equal(remote.length, 0);
  const before = requested.length;
  await page.getByRole("button", { name: "Open figure", exact: true }).click();
  const figure = page.getByRole("region", {
      name: "3D-статуэтка проектора",
      exact: true,
    }),
    canvas = figure.locator("canvas");
  await page.waitForFunction(
    () => Number(document.querySelector("canvas")?.dataset.triangles) > 1000,
    {},
    { timeout: 30000 },
  );
  assert(
    requested.length > before,
    "scene implementation is lazy loaded after explicit request",
  );
  assert.equal(await canvas.count(), 1);
  assert.equal(remote.length, 0, "no model/texture/CDN requests");
  const initialYaw = await canvas.getAttribute("data-yaw");
  await figure
    .getByRole("button", { name: "Повернуть статуэтку вправо", exact: true })
    .click();
  await page.waitForFunction(
    (yaw) => document.querySelector("canvas")?.dataset.yaw !== yaw,
    initialYaw,
  );
  const camera = await canvas.getAttribute("data-camera");
  await figure
    .getByRole("button", { name: "Приблизить статуэтку", exact: true })
    .click();
  await page.waitForFunction(
    (old) => document.querySelector("canvas")?.dataset.camera !== old,
    camera,
  );
  await figure
    .getByRole("button", { name: "Вернуть исходный ракурс", exact: true })
    .click();
  await figure
    .getByRole("button", { name: "Тёплое освещение статуэтки", exact: true })
    .click();
  assert.equal(
    await figure
      .getByRole("button", { name: "Тёплое освещение статуэтки", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  // Real orbit controls, not a CSS tilt: moving the pointer changes the camera.
  const beforeDrag = await canvas.getAttribute("data-camera"),
    box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.6, {
    steps: 8,
  });
  await page.mouse.up();
  await page.waitForFunction(
    (old) => document.querySelector("canvas")?.dataset.camera !== old,
    beforeDrag,
  );
  await figure
    .getByRole("button", { name: "Автовращение статуэтки", exact: true })
    .click();
  const yaw = await canvas.getAttribute("data-yaw");
  await page.waitForFunction(
    (old) => document.querySelector("canvas")?.dataset.yaw !== old,
    yaw,
  );
  await figure
    .getByRole("button", { name: "Автовращение статуэтки", exact: true })
    .click();
  await page.waitForTimeout(150);
  const idleFrames = await canvas.getAttribute("data-frames");
  await page.waitForTimeout(250);
  assert.equal(
    await canvas.getAttribute("data-frames"),
    idleFrames,
    "paused viewer has no perpetual rendering loop",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => document.querySelector(".cc-figure-motion")?.disabled,
  );
  assert(
    await figure
      .getByRole("button", { name: "Автовращение статуэтки", exact: true })
      .isDisabled(),
  );
  for (const width of [320, 390, 760, 1100]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await canvas.waitFor();
  }
  if (process.env.COLLECTION_3D_SCREENSHOTS === "1") {
    await mkdir("/tmp/mm-figurine", { recursive: true });
    await figure
      .getByRole("button", { name: "Вернуть исходный ракурс", exact: true })
      .click();
    await figure.screenshot({
      path: "/tmp/mm-figurine/projector.png",
      animations: "disabled",
    });
    const transparent = await page.addStyleTag({
      content:
        "html,body,.figure-fixture,.cc-figure,.cc-figure-viewport {background:transparent!important}",
    });
    await canvas.screenshot({
      path: "/tmp/mm-figurine/projector-transparent.png",
      omitBackground: true,
      animations: "disabled",
    });
    await transparent.evaluate((el) => el.remove());
  }
  await canvas.evaluate((el) =>
    el.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(),
  );
  await figure.getByText(/3D недоступно/).waitFor();
  assert.equal(await canvas.count(), 0, "lost context is torn down");
  await figure
    .getByRole("button", { name: "Повторить 3D", exact: true })
    .click();
  await page.waitForFunction(
    () => Number(document.querySelector("canvas")?.dataset.triangles) > 1000,
  );
  await page.getByRole("button", { name: "Close figure", exact: true }).click();
  assert.equal(await page.locator("canvas").count(), 0);
  // Probe is opt-in before provider consent; never creates a watch or contacts any API.
  await page.getByRole("button", { name: "Смотреть", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("summary").click();
  await dialog
    .getByRole("button", { name: "Включить проверку событий", exact: true })
    .click();
  assert.equal(remote.length, 0);
  const frameReady = page.waitForEvent("framenavigated", {
    predicate: (f) => f.url().startsWith("https://rutube.ru/"),
  });
  await dialog
    .getByRole("button", { name: "Подключить Rutube", exact: true })
    .click();
  await frameReady;
  await dialog.locator("iframe").waitFor();
  const provider = () =>
    page.frames().find((f) => f.url().startsWith("https://rutube.ru/"));
  await page.waitForFunction(
    () => !!document.querySelector(".material-player iframe"),
  );
  const send = async (payload) =>
    provider().evaluate(
      ({ payload, origin }) => parent.postMessage(payload, origin),
      { payload, origin: base },
    );
  await send({
    type: "player:ready",
    data: { url: "privateSignedKey", account: "private" },
  });
  await dialog.getByText("player:ready", { exact: true }).waitFor();
  await send(
    JSON.stringify({
      type: "player:currentTime",
      data: { time: 42.1, token: "privateSignedKey" },
    }),
  );
  await dialog.getByText("player:currentTime", { exact: true }).waitFor();
  await send({ type: "ad:started", data: { tracking: "private" } });
  await dialog.getByText("ad:started", { exact: true }).waitFor();
  await page.evaluate(() =>
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://rutube.ru",
        source: window,
        data: { type: "player:playComplete" },
      }),
    ),
  );
  assert.equal(
    await dialog.getByText("player:playComplete", { exact: true }).count(),
    0,
    "same-origin-name wrong frame cannot forge probe events",
  );
  const downloadPromise = page.waitForEvent("download");
  await dialog
    .getByRole("button", { name: "Скачать диагностический JSON", exact: true })
    .click();
  const download = await downloadPromise,
    reportText = await readFile(await download.path(), "utf8"),
    report = JSON.parse(reportText);
  assert.equal(report.viewingProof, false);
  assert.equal(report.events.length, 3);
  assert(!reportText.includes("private"));
  assert(!reportText.includes("0123456789abcdef"));
  assert.equal(
    requested.filter((url) => url.includes("/api/")).length,
    1,
    "only the initial gallery read; probe never calls an API",
  );
  assert.deepEqual(
    await provider().evaluate(() => window.received),
    [],
    "probe never sends player commands",
  );
  await dialog
    .getByRole("button", {
      name: "Остановить и очистить проверку",
      exact: true,
    })
    .click();
  assert.equal(
    await dialog
      .getByRole("region", {
        name: "События основного Rutube-плеера",
        exact: true,
      })
      .count(),
    0,
  );
  await dialog
    .getByRole("button", { name: "Закрыть просмотр", exact: true })
    .click();
  assert.deepEqual(errors, []);
  // Explicit WebGL-unavailable fallback, on a separate browser page.
  const fallback = await context.newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).startsWith("webgl") || type === "experimental-webgl")
        return null;
      return original.call(this, type, ...args);
    };
  });
  await fallback.goto(base);
  await fallback
    .getByRole("button", { name: "Open figure", exact: true })
    .click();
  await fallback.getByText(/3D недоступно/).waitFor();
  assert.equal(await fallback.locator("canvas").count(), 0);
  await fallback
    .getByRole("button", { name: "Open coupe", exact: true })
    .click();
  await fallback
    .getByRole("region", { name: "3D-статуэтка неонового купе", exact: true })
    .getByText(/3D недоступно/)
    .waitFor();
  assert.equal(
    await fallback.locator(".cc-figure-fallback img").getAttribute("src"),
    "/images/collectibles/neon-pursuit-card-low-poly.webp",
  );
  assert.equal(await fallback.locator("canvas").count(), 0);
  await fallback
    .getByRole("button", { name: "Open relic", exact: true })
    .click();
  await fallback
    .getByRole("region", {
      name: "3D-статуэтка орбитального артефакта",
      exact: true,
    })
    .getByText(/3D недоступно/)
    .waitFor();
  assert.equal(
    await fallback.locator(".cc-figure-fallback img").getAttribute("src"),
    "/images/collectibles/orbital-relic-card-low-poly.webp",
  );
  assert.equal(await fallback.locator("canvas").count(), 0);
  await fallback
    .getByRole("button", { name: "Open seat", exact: true })
    .click();
  await fallback
    .getByRole("region", { name: "3D-статуэтка кресла с билетом", exact: true })
    .getByText(/3D недоступно/)
    .waitFor();
  assert.equal(
    await fallback.locator(".cc-figure-fallback img").getAttribute("src"),
    "/images/collectibles/first-ticket-card-low-poly.webp",
  );
  assert.equal(await fallback.locator("canvas").count(), 0);
  await fallback.close();
  // Gallery discoverability, including locked previews and keyboard focus restoration.
  const gallery = page.getByRole("region", {
    name: "Коллекция киноартефактов",
  });
  await gallery.locator(".cc-item").first().waitFor();
  assert.equal(await gallery.locator(".cc-3d-badge").count(), 10);
  assert.equal(await gallery.locator("canvas").count(), 0);
  const open3d = gallery
    .locator(".cc-item")
    .filter({
      has: page.getByRole("heading", {
        name: "Хранитель историй",
        exact: true,
      }),
    })
    .getByRole("button", {
      name: "Смотреть в 3D",
      exact: true,
    });
  assert.equal(await open3d.count(), 1);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await open3d.focus();
    await page.keyboard.press("Enter");
    const figureDialog = page.getByRole("dialog", {
      name: "Хранитель историй",
    });
    await figureDialog.waitFor();
    assert.equal(
      await figureDialog
        .getByRole("button", { name: "3D-статуэтка", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await figureDialog.locator(".cc-figure-canvas").waitFor();
    await page.keyboard.press("Escape");
    await figureDialog.waitFor({ state: "detached" });
    assert(await open3d.evaluate((el) => el === document.activeElement));
    assert.equal(await page.locator(".cc-figure-canvas").count(), 0);
  }
  await gallery
    .getByRole("button", {
      name: "Рассмотреть: Хранитель историй",
      exact: true,
    })
    .click();
  assert.equal(
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Карточка", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".cc-figure-canvas").count(), 0);
  await page.keyboard.press("Escape");
  // Each additional real mesh owns its scene and never inherits another item's state.
  assert.equal(
    await gallery
      .getByRole("button", { name: "Смотреть в 3D", exact: true })
      .count(),
    10,
  );
  for (const spec of [
    {
      name: "Неоновый след",
      id: "neon-pursuit",
      key: "neon-coupe",
      label: "3D-статуэтка неонового купе",
    },
    {
      name: "За горизонтом",
      id: "orbital-relic",
      key: "orbital-relic",
      label: "3D-статуэтка орбитального артефакта",
    },
    {
      name: "Место в первом ряду",
      id: "first-ticket",
      key: "front-row",
      label: "3D-статуэтка кресла с билетом",
    },
    ...expansionSpecs,
  ]) {
    const itemCTA = gallery
      .locator(".cc-item")
      .filter({
        has: page.getByRole("heading", { name: spec.name, exact: true }),
      })
      .getByRole("button", { name: "Смотреть в 3D", exact: true });
    for (const width of expansionSpecs.some((item) => item.id === spec.id)
      ? [1440, 390]
      : [1440, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await itemCTA.focus();
      await page.keyboard.press("Enter");
      const itemDialog = page.getByRole("dialog", {
        name: spec.name,
        exact: true,
      });
      const itemFigure = itemDialog.getByRole("region", {
        name: spec.label,
        exact: true,
      });
      const itemCanvas = itemFigure.locator("canvas");
      await itemCanvas.waitFor();
      assert.equal(await itemCanvas.getAttribute("data-figure"), spec.key);
      await page.waitForFunction(
        () => Number(document.querySelector("canvas")?.dataset.triangles) > 300,
      );
      assert.equal(await page.locator("canvas").count(), 1);
      const yaw = await itemCanvas.getAttribute("data-yaw");
      await itemFigure
        .getByRole("button", {
          name: "Повернуть статуэтку вправо",
          exact: true,
        })
        .click();
      await page.waitForFunction(
        (old) => document.querySelector("canvas")?.dataset.yaw !== old,
        yaw,
      );
      const camera = await itemCanvas.getAttribute("data-camera");
      await itemFigure
        .getByRole("button", { name: "Приблизить статуэтку", exact: true })
        .click();
      await page.waitForFunction(
        (old) => document.querySelector("canvas")?.dataset.camera !== old,
        camera,
      );
      await itemFigure
        .getByRole("button", { name: "Вернуть исходный ракурс", exact: true })
        .click();
      assert(
        await itemFigure
          .getByRole("button", { name: "Автовращение статуэтки", exact: true })
          .isDisabled(),
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      if (width === 1440) {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const motion = itemFigure.getByRole("button", {
          name: "Автовращение статуэтки",
          exact: true,
        });
        await page.waitForFunction(
          () => !document.querySelector(".cc-figure-motion")?.disabled,
        );
        const beforeSpin = await itemCanvas.getAttribute("data-yaw");
        await motion.click();
        await page.waitForFunction(
          (old) => document.querySelector("canvas")?.dataset.yaw !== old,
          beforeSpin,
        );
        await motion.click();
        await itemFigure
          .getByRole("button", {
            name: "Тёплое освещение статуэтки",
            exact: true,
          })
          .click();
        assert.equal(
          await itemFigure
            .getByRole("button", {
              name: "Тёплое освещение статуэтки",
              exact: true,
            })
            .getAttribute("aria-pressed"),
          "true",
        );
        await itemFigure
          .getByRole("button", {
            name: "Тёплое освещение статуэтки",
            exact: true,
          })
          .click();
        await page.emulateMedia({ reducedMotion: "reduce" });
        await itemFigure
          .getByRole("button", { name: "Вернуть исходный ракурс", exact: true })
          .click();
        await page.waitForTimeout(150);
        const idle = await itemCanvas.getAttribute("data-frames");
        await page.waitForTimeout(250);
        assert.equal(
          await itemCanvas.getAttribute("data-frames"),
          idle,
          `${spec.id} pauses rendering when idle`,
        );
      }
      if (width === 1440 && process.env.COLLECTION_3D_SCREENSHOTS === "1") {
        await itemFigure.screenshot({
          path: `/tmp/mm-figurine/${spec.key}.png`,
          animations: "disabled",
        });
        const clear = await page.addStyleTag({
          content:
            "html,body,.cc-dialog,.cc-detail-stage,.cc-figure,.cc-figure-viewport {background:transparent!important}",
        });
        await itemCanvas.screenshot({
          path: `/tmp/mm-figurine/${spec.key}-transparent.png`,
          omitBackground: true,
          animations: "disabled",
        });
        await clear.evaluate((el) => el.remove());
      }
      await itemDialog
        .getByRole("button", { name: "Карточка", exact: true })
        .click();
      assert.equal(await page.locator("canvas").count(), 0);
      await itemDialog
        .getByRole("button", { name: "3D-статуэтка", exact: true })
        .click();
      await itemCanvas.waitFor();
      if (width === 390) {
        await itemCanvas.evaluate((el) =>
          el
            .getContext("webgl2")
            .getExtension("WEBGL_lose_context")
            .loseContext(),
        );
        await itemFigure.getByText(/3D недоступно/).waitFor();
        assert.equal(
          await itemFigure
            .locator(".cc-figure-fallback img")
            .getAttribute("src"),
          `/images/collectibles/${spec.id}-card-low-poly.webp`,
        );
        await itemFigure
          .getByRole("button", { name: "Повторить 3D", exact: true })
          .click();
        await itemCanvas.waitFor();
      }
      await page.keyboard.press("Escape");
      await itemDialog.waitFor({ state: "detached" });
      assert(await itemCTA.evaluate((el) => el === document.activeElement));
      assert.equal(await page.locator("canvas").count(), 0);
    }
  }
  assert.equal(
    remote.filter((url) => !url.startsWith("https://rutube.ru/play/embed/"))
      .length,
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS 3D discovery: ten figurine badges/CTAs, locked previews, independent scenes, coupe/relic/seat orbit/zoom/reset, reduced-motion, mobile/desktop keyboard entry, correct unavailable fallback, focus and disposal.",
  );
  console.log(
    "PASS actual 3D/probe harness: lazy real WebGL meshes, no external assets, orbit/buttons/zoom/light/animation, reduced-motion, four widths, context loss/retry/unmount and unavailable fallback; opt-in Rutube origin+frame-bound sanitized export with no commands/storage/API writes. Provider was MOCKED, not live playback verification.",
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
}
