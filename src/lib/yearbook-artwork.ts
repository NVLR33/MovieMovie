import type { WrappedData } from "@/components/profile/wrapped-experience";
import { wrappedPosterSource } from "./wrapped-poster";
import type { WrappedTitle } from "./wrapped-facts";
import {
  yearbookDirection,
  yearbookGenreWorld,
  yearbookNoun,
  type YearbookDirection,
} from "./yearbook-direction";

export const YEARBOOK_FORMATS = {
  story: { label: "История", width: 1080, height: 1920 },
  post: { label: "Публикация", width: 1080, height: 1350 },
  square: { label: "Квадрат", width: 1080, height: 1080 },
} as const;
export type YearbookFormat = keyof typeof YEARBOOK_FORMATS;
export type YearbookCard =
  | "intro"
  | "first"
  | "time"
  | "watches"
  | "genre"
  | "movie"
  | "runtime"
  | "months"
  | "achievements"
  | "summary";
export const YEARBOOK_THEMES = [
  {
    id: "premiere",
    label: "Премьера",
    bg: "#16090c",
    ink: "#fff9ee",
    accent: "#ff9a45",
    sticker: "#eff597",
  },
  {
    id: "afterglow",
    label: "Послесвечение",
    bg: "#1c092e",
    ink: "#fff5ff",
    accent: "#d163ff",
    sticker: "#ff9bc9",
  },
  {
    id: "matinee",
    label: "Матине",
    bg: "#071e21",
    ink: "#ecfff9",
    accent: "#9ef2a2",
    sticker: "#51bceb",
  },
] as const;
export type YearbookTheme = (typeof YEARBOOK_THEMES)[number]["id"];
export function yearbookSafeArea(format: YearbookFormat) {
  const { width, height } = YEARBOOK_FORMATS[format];
  return {
    width,
    height,
    left: 72,
    right: 1008,
    top: format === "story" ? 190 : 64,
    bottom: height - (format === "story" ? 220 : 64),
  };
}
export const YEARBOOK_CARDS: { id: YearbookCard; label: string }[] = [
  { id: "intro", label: "Твой киногод" },
  { id: "time", label: "Время в кино" },
  { id: "watches", label: "Масштаб года" },
  { id: "genre", label: "Мой жанр" },
  { id: "first", label: "Первый сеанс" },
  { id: "movie", label: "Личные топы" },
  { id: "runtime", label: "Не хотелось уходить" },
  { id: "months", label: "Ритм года" },
  { id: "achievements", label: "Достижения" },
  { id: "summary", label: "Мой киногод" },
];
const n = (value: number) =>
  value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const display = (size: number, weight = 700) =>
  `${weight} ${size}px "Unbounded Variable",sans-serif`;
const body = (size: number, weight = 500) =>
  `${weight} ${size}px "Golos Text Variable",sans-serif`;
type Ctx = CanvasRenderingContext2D;
function rect(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  r = 0,
) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function text(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  width = 900,
  align: CanvasTextAlign = "center",
  face = display,
) {
  c.font = face(size);
  while (size > 16 && c.measureText(value).width > width) c.font = face(--size);
  while (value.length > 1 && c.measureText(value).width > width)
    value = value.slice(0, -2) + "…";
  c.textAlign = align;
  c.textBaseline = "alphabetic";
  c.fillStyle = color;
  c.fillText(value, x, y);
}
function lines(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  color: string,
  max = 3,
  align: CanvasTextAlign = "center",
  face = body,
) {
  c.font = face(size);
  const rows: string[] = [];
  for (const paragraph of value.trim().split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) rows.push(line);
      line = "";
      for (const char of Array.from(word)) {
        if (line && c.measureText(line + char).width > width) {
          rows.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) rows.push(line);
  }
  rows.slice(0, max).forEach((row, index) => {
    if (index === max - 1 && rows.length > max) {
      while (row && c.measureText(row + "…").width > width)
        row = row.slice(0, -1);
      row += "…";
    }
    text(c, row, x, y + index * size * 1.27, size, color, width, align, face);
  });
}
const imageCache = new WeakMap<
  WrappedData,
  Map<string, Promise<HTMLImageElement | null>>
>();
function image(
  data: WrappedData,
  src: string,
): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let cache = imageCache.get(data);
  if (!cache) {
    cache = new Map();
    imageCache.set(data, cache);
  }
  const previous = cache.get(src);
  if (previous) return previous;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (result: HTMLImageElement | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (!result) cache!.delete(src);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish(null);
      img.src = "";
    }, 10000);
    img.referrerPolicy = "no-referrer";
    img.onload = () => finish(img.naturalWidth ? img : null);
    img.onerror = () => finish(null);
    img.src = src;
  });
  cache.set(src, promise);
  return promise;
}

type Scene = {
  c: Ctx;
  data: WrappedData;
  colors: YearbookDirection;
  images: Map<string, HTMLImageElement | null>;
  missing: string[];
};
function polygon(c: Ctx, points: number[][], color: string | CanvasGradient) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function stroke(c: Ctx, points: number[][], color: string, width = 2) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function circle(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function number(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  width = 880,
) {
  c.save();
  c.font = `650 ${size}px "Rubik Variable",sans-serif`;
  c.translate(x, y);
  c.scale(Math.min(1, width / Math.max(1, c.measureText(value).width)), 1);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = color;
  c.fillText(value, 0, 0);
  c.restore();
}
/** Stable film stock; no remote decoration, randomness, clocks or per-frame work. */
let stock: HTMLCanvasElement | undefined;
function filmStock(c: Ctx, opacity = 0.1) {
  if (!stock) {
    stock = document.createElement("canvas");
    stock.width = 540;
    stock.height = 960;
    const g = stock.getContext("2d");
    if (g) {
      const pixels = g.createImageData(540, 960);
      let seed = 1977;
      for (let i = 0; i < pixels.data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const v = seed >>> 24;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
        pixels.data[i + 3] = 255;
      }
      g.putImageData(pixels, 0, 0);
    }
  }
  c.save();
  c.globalCompositeOperation = "soft-light";
  c.globalAlpha = opacity;
  c.drawImage(stock, 0, 0, 1080, 1920);
  c.restore();
}
function glow(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  strength = 0.5,
) {
  c.save();
  c.globalAlpha = strength;
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(0.25, color + "90");
  light.addColorStop(1, color + "00");
  c.fillStyle = light;
  c.fillRect(0, 0, 1080, 1920);
  c.restore();
}
function drawCrop(
  c: Ctx,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  c.drawImage(
    img,
    x + (w - img.naturalWidth * scale) / 2,
    y + (h - img.naturalHeight * scale) / 2,
    img.naturalWidth * scale,
    img.naturalHeight * scale,
  );
}
/** Only already-selected authentic covers are used; never inferred as genre stills. */
function photographicBackdrop(
  scene: Scene,
  movie: WrappedTitle | null | undefined,
  opacity = 0.6,
) {
  const { c, images, colors: p } = scene,
    img = images.get(wrappedPosterSource(movie));
  if (!img) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, 1080, 1920);
  c.clip();
  c.globalAlpha = opacity;
  drawCrop(c, img, 0, -80, 1080, 2080);
  c.globalAlpha = 1;
  const shade = c.createLinearGradient(0, 0, 0, 1920);
  shade.addColorStop(0, p.background + "f5");
  shade.addColorStop(0.38, p.background + "70");
  shade.addColorStop(0.7, p.background + "a0");
  shade.addColorStop(1, p.background);
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, 1920);
  c.restore();
}
function atmosphere(scene: Scene, card: YearbookCard) {
  const { c, colors: p, data } = scene;
  rect(c, 0, 0, 1080, 1920, p.background);
  const subject =
    card === "movie"
      ? data.facts?.topRated[0] || data.bestMovie
      : card === "runtime"
        ? data.facts?.topTime[0]
        : data.posters[0];
  if (["intro", "movie", "runtime", "summary"].includes(card))
    photographicBackdrop(scene, subject);
  if (card !== "first") {
    glow(c, 1020, 400, 850, p.accent, 0.42);
    glow(c, -160, 1300, 700, p.secondary, 0.5);
    const vignette = c.createRadialGradient(540, 880, 170, 540, 880, 1100);
    vignette.addColorStop(0, "#00000000");
    vignette.addColorStop(1, "#000000a0");
    c.fillStyle = vignette;
    c.fillRect(0, 0, 1080, 1920);
  }
  filmStock(c, card === "first" ? 0.16 : 0.09);
}
function cover(
  scene: Scene,
  movie: WrappedTitle | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  angle = 0,
  frame = 0,
) {
  const { c, images, missing, colors } = scene;
  const img = images.get(wrappedPosterSource(movie));
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.rotate((angle * Math.PI) / 180);
  c.shadowColor = "#000000a0";
  c.shadowBlur = 26;
  c.shadowOffsetY = 12;
  rect(
    c,
    -w / 2 - frame,
    -h / 2 - frame,
    w + frame * 2,
    h + frame * 2,
    "#17171b",
    2,
  );
  c.shadowColor = "transparent";
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 3);
  c.clip();
  if (img) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    c.drawImage(
      img,
      (-img.naturalWidth * scale) / 2,
      (-img.naturalHeight * scale) / 2,
      img.naturalWidth * scale,
      img.naturalHeight * scale,
    );
  } else {
    rect(c, -w / 2, -h / 2, w, h, "#303246");
    // Poster title fallback uses the same bounded local coordinate system as its image.
    lines(
      c,
      movie?.title || "Следующая история",
      0,
      -20,
      w - 30,
      Math.min(32, w / 8),
      "#fff3db",
      3,
    );
    if (movie && !missing.includes(movie.title)) missing.push(movie.title);
  }
  c.restore();
}
function label(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  color: string,
  width = 900,
  align: CanvasTextAlign = "left",
) {
  text(c, value, x, y, 28, color, width, align, body);
}
function headline(
  c: Ctx,
  value: string,
  color: string,
  y = 300,
  size = 76,
  max = 3,
) {
  lines(c, value, 90, y, 900, size, color, max, "left", display);
}
function tape(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  color: string,
  angle = -0.1,
) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha = 0.85;
  rect(c, -w / 2, -22, w, 44, color);
  c.restore();
}
function filmFrame(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  rect(c, x, y, w, h, color, 10);
  for (let i = 0; i < 8; i++) {
    rect(c, x + 8, y + 15 + (i * (h - 30)) / 8, 12, 20, "#fff7df", 2);
    rect(c, x + w - 20, y + 15 + (i * (h - 30)) / 8, 12, 20, "#fff7df", 2);
  }
}
function intro(scene: Scene) {
  const { c, data, colors: p } = scene;
  label(c, "ЛИЧНАЯ ПРЕМЬЕРА / ТОЛЬКО ТВОИ ИСТОРИИ", 90, 250, p.ink);
  headline(c, "Это был\nтвой киногод.", p.ink, 370, 78, 2);
  // Oversized transparent-year impression, like a film festival's printed key art.
  c.save();
  c.shadowColor = p.accent + "80";
  c.shadowBlur = 65;
  number(c, String(data.year), 540, 800, 355, p.ink, 910);
  c.restore();
  const posters = data.posters.slice(0, 6),
    count = posters.length;
  // Covers have real scale and overlap; no confetti, cartoon burst or placeholder films.
  posters.forEach((item, i) => {
    const center = (count - 1) / 2,
      dx = i - center;
    cover(
      scene,
      item,
      540 + dx * 132 - 165,
      920 + Math.abs(dx) * 32,
      330,
      480,
      dx * 7,
      5,
    );
  });
  if (!count) {
    stroke(
      c,
      [
        [90, 1060],
        [990, 1060],
      ],
      p.accent,
      3,
    );
    headline(c, "Твоя история\nуже началась.", p.ink, 1180, 64, 2);
  }
  rect(c, 90, 1500, 64, 5, p.accent);
  label(c, "И ВСЕ ЭТИ ИСТОРИИ — ТВОИ.", 180, 1520, p.ink, 800);
}

function time(scene: Scene) {
  const { c, data, colors: p } = scene;
  // A smoky projection cone, photographic falloff instead of illustrated auditorium seats.
  glow(c, 880, 1270, 800, p.accent, 0.3);
  const beam = c.createLinearGradient(850, 1300, 150, 400);
  beam.addColorStop(0, p.accent + "60");
  beam.addColorStop(1, p.ink + "00");
  polygon(
    c,
    [
      [850, 1320],
      [-100, 240],
      [1180, 200],
    ],
    beam,
  );
  filmStock(c, 0.07);
  label(c, "ПРИГЛУШАЕМ СВЕТ. НАЧИНАЕТСЯ КИНО.", 90, 260, p.ink);
  headline(c, "Ты был в других\nмирах целых", p.ink, 410, 68, 2);
  c.save();
  c.shadowColor = p.accent + "80";
  c.shadowBlur = 75;
  number(c, n(data.hours), 540, 1050, 500, p.ink, 900);
  c.restore();
  label(
    c,
    yearbookNoun(data.hours, "час", "часа", "часов").toUpperCase(),
    540,
    1160,
    p.ink,
    800,
    "center",
  );
  stroke(
    c,
    [
      [90, 1330],
      [990, 1330],
    ],
    p.accent,
    2,
  );
  text(
    c,
    `${n(data.minutes)} ${yearbookNoun(data.minutes, "минута", "минуты", "минут")} вне повседневности`,
    90,
    1420,
    40,
    p.ink,
    900,
    "left",
    body,
  );
  label(c, "ВРЕМЯ ПО КАТАЛОГУ · НЕ ТАЙМЕР ПРОСМОТРА", 90, 1540, p.ink, 900);
}

function watches(scene: Scene) {
  const { c, data, colors: p } = scene,
    facts = data.facts;
  polygon(
    c,
    [
      [0, 1010],
      [1080, 935],
      [1080, 1920],
      [0, 1920],
    ],
    p.secondary,
  );
  headline(c, "Вот это\nкиноразмах!", p.ink, 300, 86, 2);
  const standalone = facts?.standalonePosters || [],
    episodic = facts?.episodicPosters || [];
  if (!facts) {
    number(c, n(data.watches), 540, 960, 450, p.ink);
    label(c, "ПРОСМОТРОВ ЗА ГОД", 540, 1070, p.ink, 880, "center");
    data.posters
      .slice(0, 3)
      .forEach((movie, i) =>
        cover(scene, movie, 170 + i * 245, 1190, 220, 300, (i - 1) * 8, 5),
      );
    return;
  }
  standalone.slice(0, 3).forEach((movie, i) => {
    filmFrame(c, 580 + i * 38, 500 + i * 25, 300, 410, "#111113");
    cover(scene, movie, 612 + i * 38, 520 + i * 25, 236, 365, 0);
  });
  if (!standalone.length) {
    stroke(
      c,
      [
        [620, 720],
        [890, 720],
      ],
      p.ink + "55",
      2,
    );
    label(c, "ИСТОРИИ ЗА КАДРОМ", 750, 775, p.ink, 290, "center");
  }
  number(c, n(facts.standaloneMarks), 310, 795, 270, p.ink, 410);
  lines(
    c,
    `${yearbookNoun(facts.standaloneMarks, "просмотр", "просмотра", "просмотров")} фильмов\nи анимации`,
    310,
    870,
    420,
    34,
    p.ink,
    2,
  );
  episodic
    .slice(0, 3)
    .forEach((movie, i) =>
      cover(
        scene,
        movie,
        565 + i * 45,
        1065 + i * 35,
        285,
        385,
        (i - 1) * 9,
        10,
      ),
    );
  if (!episodic.length) {
    stroke(
      c,
      [
        [620, 1250],
        [890, 1250],
      ],
      p.ink + "55",
      2,
    );
    label(c, "ИСТОРИИ ЗА КАДРОМ", 750, 1305, p.ink, 290, "center");
  }
  number(c, n(facts.episodicMarks), 310, 1300, 245, p.ink, 410);
  lines(
    c,
    `${yearbookNoun(facts.episodicMarks, "просмотр", "просмотра", "просмотров")}\nсериалов`,
    310,
    1380,
    420,
    37,
    p.ink,
    2,
  );
  label(c, "Каждая история на своём месте.", 540, 1570, p.ink, 880, "center");
}
function genre(scene: Scene) {
  const { c, data, colors: p } = scene,
    name = data.topGenres[0]?.name,
    world = yearbookGenreWorld(name || "");
  // Abstract light/scattering; never present arbitrary watched covers as genre evidence.
  const horizon = world === "cosmos" ? 880 : 1040;
  c.save();
  c.translate(540, horizon);
  c.rotate(world === "noir" ? -0.32 : world === "curtain" ? 0.16 : -0.1);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 145;
    const light = c.createLinearGradient(0, -850, 0, 500);
    light.addColorStop(0, p.accent + "00");
    light.addColorStop(0.65, p.accent + (i % 2 ? "20" : "50"));
    light.addColorStop(1, p.accent + "00");
    c.fillStyle = light;
    c.fillRect(x, -850, 8 + (i % 3) * 7, 1350);
  }
  c.restore();
  glow(c, world === "noir" ? 880 : 540, horizon, 500, p.accent, 0.75);
  // Hazy horizon, dust and subtle anamorphic flare are light, not new factual imagery.
  const flare = c.createLinearGradient(90, 0, 990, 0);
  flare.addColorStop(0, p.accent + "00");
  flare.addColorStop(0.5, p.ink + "b0");
  flare.addColorStop(1, p.accent + "00");
  c.fillStyle = flare;
  c.fillRect(90, horizon, 900, 2);
  filmStock(c, 0.08);
  label(c, "ТВОЁ КИНО ПРИТЯГИВАЕТ", 90, 260, p.ink);
  lines(
    c,
    name || "Кино без границ",
    90,
    410,
    900,
    104,
    p.ink,
    3,
    "left",
    display,
  );
  const count = data.topGenres[0]?.count;
  if (count !== undefined) {
    number(c, n(count), 540, 1100, 330, p.ink, 850);
    label(c, "ОТМЕТОК С ЭТИМ ЖАНРОМ", 540, 1195, p.ink, 880, "center");
  } else headline(c, "Целая вселенная\nвпереди.", p.ink, 960, 70, 2);
  stroke(
    c,
    [
      [90, 1310],
      [990, 1310],
    ],
    p.ink + "55",
    2,
  );
  data.topGenres.slice(1, 4).forEach((item, i) => {
    label(c, item.name, 90, 1395 + i * 70, p.ink, 720);
    text(c, n(item.count), 990, 1395 + i * 70, 36, p.ink, 150, "right", body);
  });
}

function first(scene: Scene) {
  const { c, data, colors: p } = scene,
    first = data.facts?.firstWatch;
  // Paper stock, perforation and date stamp: a quiet, tactile break in the party.
  for (let i = 0; i < 24; i++) circle(c, i * 50, 120, 12, p.ink + "18");
  const date = first
    ? new Date(first.date).toLocaleDateString("ru-RU", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
      })
    : String(data.year);
  number(c, date, 540, 390, 220, p.accent, 880);
  text(c, "Здесь всё началось.", 540, 485, 51, p.ink, 880, "center", display);
  c.save();
  c.translate(540, 1000);
  c.rotate(-0.055);
  c.shadowColor = p.ink + "30";
  c.shadowBlur = 35;
  rect(c, -375, -430, 750, 900, "#f6edda", 2);
  c.restore();
  cover(scene, first, 230, 590, 620, 720, -3.15);
  tape(c, 300, 580, 230, p.secondary, 0.14);
  tape(c, 805, 1300, 190, p.accent, -0.18);
  lines(
    c,
    first?.title || "Первая история ещё за кадром",
    540,
    1390,
    850,
    38,
    p.ink,
    2,
    "center",
    display,
  );
  for (let i = 0; i < 36; i++)
    rect(c, 150 + i * 13, 1490, 3 + (i % 3), 80, p.ink);
  label(
    c,
    first ? "ПЕРВЫЙ СЕАНС" : "КИНОБИЛЕТ",
    990,
    1520,
    p.accent,
    350,
    "right",
  );
  label(c, `КИНОГОД / ${data.year}`, 990, 1570, p.ink, 350, "right");
}
function movie(scene: Scene) {
  const { c, data, colors: p } = scene,
    rated = data.facts?.topRated || (data.bestMovie ? [data.bestMovie] : []);
  label(c, "ОФИЦИАЛЬНЫЙ ВЫБОР / ТВОИ ОЦЕНКИ", 90, 255, p.accent);
  headline(
    c,
    rated.length ? "Главную роль\nты отдал им." : "Главная роль\nещё свободна.",
    p.ink,
    380,
    76,
    2,
  );
  if (rated[0]) {
    // The winning cover dominates the frame, flanked by real runners-up only.
    if (rated[1]) cover(scene, rated[1], 100, 790, 250, 380, -8, 4);
    if (rated[2]) cover(scene, rated[2], 730, 790, 250, 380, 8, 4);
    glow(c, 540, 890, 440, p.accent, 0.35);
    cover(scene, rated[0], 320, 600, 440, 660, 0, 5);
    rect(c, 360, 1210, 360, 110, "#15120d", 2);
    text(
      c,
      `★ ${n(rated[0].rating)} / 10`,
      540,
      1280,
      52,
      p.accent,
      320,
      "center",
      body,
    );
  } else {
    number(c, "—", 540, 1030, 300, p.accent);
  }
  lines(
    c,
    rated[0]?.title ||
      "Поставь оценку любимой истории — и она займёт своё место.",
    540,
    1410,
    900,
    43,
    p.ink,
    2,
    "center",
    display,
  );
  label(c, "ТВОЙ ВКУС. ТВОИ ПРАВИЛА.", 540, 1570, p.accent, 900, "center");
}

function runtime(scene: Scene) {
  const { c, data, colors: p } = scene,
    top = data.facts?.topTime || [],
    lead = top[0];
  label(c, "ДОЛЬШЕ ТИТРОВ / ПО ВРЕМЕНИ КАТАЛОГА", 90, 255, p.ink);
  headline(c, "Из этой истории\nне хотелось уходить.", p.ink, 380, 67, 2);
  if (lead) {
    cover(scene, lead, 140, 610, 430, 650, -5, 5);
    // Editorial timecode, not a cartoon clock.
    label(c, "В ТВОЁМ КИНОГОДУ", 620, 710, p.accent, 370);
    number(c, n(lead.minutes / 60), 790, 1020, 230, p.ink, 400);
    lines(c, "ч · по каталогу", 790, 1110, 350, 32, p.ink, 2);
    stroke(
      c,
      [
        [620, 1180],
        [990, 1180],
      ],
      p.accent,
      3,
    );
    lines(c, lead.title, 90, 1350, 900, 43, p.ink, 2, "left", display);
    top.slice(1, 5).forEach((item, i) => {
      const y = 1460 + i * 45;
      text(c, `${i + 2}. ${item.title}`, 90, y, 28, p.ink, 700, "left", body);
      text(
        c,
        `${n(item.minutes / 60)} ч`,
        990,
        y,
        28,
        p.ink,
        150,
        "right",
        body,
      );
    });
  } else {
    number(c, "—", 540, 1080, 380, p.accent);
    lines(
      c,
      "Время по отдельным историям пока не собрано.",
      540,
      1440,
      880,
      44,
      p.ink,
      2,
      "center",
      display,
    );
  }
}

function months(scene: Scene) {
  const { c, data, colors: p } = scene;
  headline(c, "У твоего года\nбыл свой ритм.", p.ink, 300, 80, 2);
  const best = Math.max(...data.months, 0),
    index = best > 0 ? data.months.indexOf(best) : -1;
  c.save();
  c.translate(540, 730);
  c.rotate(-0.045);
  rect(c, -420, -180, 840, 360, p.secondary, 18);
  circle(c, -420, 0, 30, p.background);
  circle(c, 420, 0, 30, p.background);
  text(
    c,
    data.bestMonth?.name || "Новый сезон",
    0,
    -45,
    85,
    p.ink,
    740,
    "center",
    display,
  );
  text(
    c,
    `${n(data.bestMonth?.count || 0)} ${yearbookNoun(data.bestMonth?.count || 0, "просмотр", "просмотра", "просмотров")}`,
    0,
    80,
    68,
    p.accent,
    750,
    "center",
    display,
  );
  c.restore();
  const labels = [
    "ЯНВ",
    "ФЕВ",
    "МАР",
    "АПР",
    "МАЙ",
    "ИЮН",
    "ИЮЛ",
    "АВГ",
    "СЕН",
    "ОКТ",
    "НОЯ",
    "ДЕК",
  ];
  data.months.slice(0, 12).forEach((value, i) => {
    const x = 90 + (i % 4) * 230,
      y = 1010 + Math.floor(i / 4) * 155,
      active = i === index;
    rect(c, x, y, 210, 135, active ? "#15140f" : p.secondary, 2);
    text(c, labels[i], x + 20, y + 35, 23, p.ink, 170, "left", body);
    text(c, n(value), x + 20, y + 105, 50, p.ink, 170, "left", display);
    if (active) rect(c, x + 20, y + 124, 170, 3, p.accent);
  });
  label(
    c,
    "У каждого года — свой темп. У этого — твой.",
    540,
    1570,
    p.ink,
    900,
    "center",
  );
}
function achievements(scene: Scene) {
  const { c, data, colors: p } = scene,
    quests = data.facts?.completedChallenges.slice(0, 3) || [],
    earned = data.challengesCompleted > 0;
  glow(c, 540, 850, 650, p.accent, 0.15);
  label(c, "НЕ ПРОСТО ЗРИТЕЛЬ", 90, 255, p.accent);
  headline(
    c,
    earned ? "Вызов принят.\nИ пройден!" : "Приключение\nтолько начинается.",
    p.ink,
    380,
    76,
    2,
  );
  c.save();
  c.shadowBlur = 65;
  c.shadowColor = p.accent + "50";
  number(c, n(data.challengesCompleted), 540, 1000, 480, p.ink, 880);
  c.restore();
  label(
    c,
    yearbookNoun(
      data.challengesCompleted,
      "ЧЕЛЛЕНДЖ",
      "ЧЕЛЛЕНДЖА",
      "ЧЕЛЛЕНДЖЕЙ",
    ),
    540,
    1090,
    p.ink,
    900,
    "center",
  );
  text(
    c,
    `+${n(data.challengeXP)} XP`,
    540,
    1220,
    80,
    p.accent,
    880,
    "center",
    display,
  );
  quests.forEach((quest, i) => {
    const y = 1340 + i * 90;
    stroke(
      c,
      [
        [90, y - 36],
        [990, y - 36],
      ],
      p.ink + "30",
      1,
    );
    text(c, quest.title, 90, y, 30, p.ink, 720, "left", body);
    text(c, `+${n(quest.xp)} XP`, 990, y, 26, p.accent, 155, "right", body);
  });
  if (!quests.length)
    lines(
      c,
      earned
        ? "Твоя коллекция побед."
        : "Новый квест. Новый повод открыть кино.",
      90,
      1450,
      900,
      46,
      p.ink,
      2,
      "left",
      display,
    );
}

function summary(scene: Scene) {
  const { c, data, colors: p } = scene;
  const banner = c.createLinearGradient(0, 0, 900, 700);
  banner.addColorStop(0, p.accent);
  banner.addColorStop(1, p.background);
  c.save();
  polygon(
    c,
    [
      [0, 0],
      [1080, 0],
      [1080, 580],
      [0, 670],
    ],
    banner,
  );
  c.clip();
  filmStock(c, 0.12);
  c.restore();
  headline(c, "Это было\nтвоё кино.", p.ink, 300, 92, 2);
  label(c, `${data.year} / ЛИЧНАЯ ПРЕМЬЕРА`, 90, 560, p.ink);
  const posters = data.posters.slice(0, 5),
    left = (1080 - (posters.length * 168 + (posters.length - 1) * 15)) / 2;
  posters.forEach((item, i) =>
    cover(scene, item, left + i * 183, 700, 168, 310, 0, 4),
  );

  number(c, n(data.watches), 310, 1240, 155, p.ink, 410);
  number(c, n(data.hours), 770, 1240, 155, p.ink, 410);
  stroke(
    c,
    [
      [540, 1110],
      [540, 1320],
    ],
    p.ink + "40",
    2,
  );
  label(
    c,
    yearbookNoun(
      data.watches,
      "просмотр",
      "просмотра",
      "просмотров",
    ).toUpperCase(),
    310,
    1305,
    p.ink,
    410,
    "center",
  );
  label(c, "ЧАСОВ КИНО", 770, 1305, p.ink, 410, "center");
  stroke(
    c,
    [
      [90, 1370],
      [990, 1370],
    ],
    p.ink + "55",
    2,
  );
  text(
    c,
    data.topGenres[0]?.name || "Кино без границ",
    90,
    1460,
    49,
    p.ink,
    900,
    "left",
    display,
  );
  label(
    c,
    data.averageRating === null
      ? "Самые важные впечатления не требуют оценок."
      : `Твоя средняя оценка — ${n(data.averageRating)}. До новых историй!`,
    90,
    1550,
    p.ink,
    900,
  );
}

/** One immutable artwork powers viewer, download and native share. No screen capture or remote decorative dependency. */
export async function renderYearbookArtwork(
  data: WrappedData,
  format: YearbookFormat,
  card: YearbookCard,
  theme: YearbookTheme,
  showName: boolean,
  missing: string[],
): Promise<Blob> {
  await document.fonts.ready;
  await Promise.all(
    ["Unbounded Variable", "Golos Text Variable", "Rubik Variable"].map(
      (face) =>
        document.fonts
          .load(`700 48px "${face}"`, "Твой киногод moviemovie 0123456789")
          .catch(() => []),
    ),
  );
  const colors = yearbookDirection(card, theme, data.topGenres[0]?.name || "");
  const { width, height } = YEARBOOK_FORMATS[format],
    canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas недоступен");
  rect(c, 0, 0, width, height, colors.background);
  const selected: (WrappedTitle | null | undefined)[] =
    card === "first"
      ? [data.facts?.firstWatch]
      : card === "movie"
        ? [
            ...(data.facts?.topRated.slice(0, 3) ||
              (data.bestMovie ? [data.bestMovie] : [])),
          ]
        : card === "runtime"
          ? data.facts?.topTime.slice(0, 1) || []
          : card === "watches"
            ? data.facts
              ? [
                  ...(data.facts.standalonePosters || []).slice(0, 3),
                  ...(data.facts.episodicPosters || []).slice(0, 3),
                ]
              : data.posters.slice(0, 3)
            : ["intro", "summary"].includes(card)
              ? data.posters.slice(0, card === "intro" ? 6 : 5)
              : [];
  const sources = [
    ...new Set(selected.map(wrappedPosterSource).filter(Boolean)),
  ];
  const images = new Map(
    await Promise.all(
      sources.map(async (src) => [src, await image(data, src)] as const),
    ),
  );
  const scale = height / 1920,
    offset = (width - 1080 * scale) / 2;
  c.save();
  c.translate(offset, 0);
  c.scale(scale, scale);
  const scene: Scene = { c, data, colors, images, missing };
  atmosphere(scene, card);
  ({
    intro,
    time,
    watches,
    genre,
    first,
    movie,
    runtime,
    months,
    achievements,
    summary,
  })[card](scene);
  if (showName)
    text(c, `@${data.username}`, 90, 1645, 25, colors.ink, 900, "left", body);
  text(c, "moviemovie", 90, 1700, 29, colors.ink, 500, "left", display);
  text(
    c,
    `МОЙ КИНОГОД / ${data.year}`,
    990,
    1700,
    22,
    colors.ink,
    420,
    "right",
    body,
  );
  c.restore();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Не удалось создать PNG")),
      "image/png",
    ),
  );
}
