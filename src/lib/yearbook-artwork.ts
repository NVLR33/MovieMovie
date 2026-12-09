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
    bg: "#ff724f",
    ink: "#fff9ee",
    accent: "#ff9a45",
    sticker: "#eff597",
  },
  {
    id: "afterglow",
    label: "Послесвечение",
    bg: "#bfa1ec",
    ink: "#fff5ff",
    accent: "#d163ff",
    sticker: "#ff9bc9",
  },
  {
    id: "matinee",
    label: "Матине",
    bg: "#b7e3b0",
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
function polygon(c: Ctx, points: number[][], color: string) {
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
function burst(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  points = 12,
  inner = 0.72,
  rotation = 0,
) {
  polygon(
    c,
    Array.from({ length: points * 2 }, (_, i) => {
      const a = (i * Math.PI) / points + rotation;
      const radius = i % 2 ? r * inner : r;
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
    }),
    color,
  );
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
/** Seeded, non-statistical party decoration; stable PNGs, no timers or random facts. */
function confetti(c: Ctx, colors: string[], seed = 7, amount = 65) {
  for (let i = 0; i < amount; i++) {
    const x = (i * 197 + seed * 71) % 1080,
      y = (i * i * 53 + seed * 97) % 1920;
    c.save();
    c.translate(x, y);
    c.rotate(i * 1.37);
    c.globalAlpha = 0.7;
    if (i % 4 === 0)
      stroke(
        c,
        [
          [-13, 0],
          [0, -13],
          [13, 0],
        ],
        colors[i % colors.length],
        4,
      );
    else rect(c, -4, -11, 8, 22, colors[i % colors.length], 2);
    c.restore();
  }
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
  c.shadowColor = "#17122545";
  c.shadowBlur = 25;
  c.shadowOffsetY = 12;
  rect(
    c,
    -w / 2 - frame,
    -h / 2 - frame,
    w + frame * 2,
    h + frame * 2,
    colors.ink,
    6,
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
function arch(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  c.beginPath();
  c.moveTo(x, y + h);
  c.lineTo(x, y + w / 2);
  c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  c.lineTo(x + w, y + h);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function intro(scene: Scene) {
  const { c, data, colors: p } = scene;
  confetti(c, [p.ink, p.accent, p.secondary], data.year);
  burst(c, 1010, 560, 290, p.accent, 14, 0.6);
  circle(c, 55, 1320, 300, p.secondary);
  headline(c, "Кино захватило\nтвой год.", p.ink, 300, 82, 2);
  c.save();
  c.translate(540, 735);
  c.rotate(-0.055);
  for (let depth = 28; depth > 0; depth -= 2)
    number(c, String(data.year), depth, depth, 300, p.secondary, 850);
  number(c, String(data.year), 0, 0, 300, p.accent, 850);
  c.restore();
  const posters = data.posters.slice(0, 6),
    total = posters.length;
  posters.forEach((movie, i) => {
    const row = total > 3 ? Math.floor(i / 3) : 0,
      count = total > 3 ? Math.min(3, total - row * 3) : total;
    const x = (1080 - (count * 230 + (count - 1) * 35)) / 2 + (i % 3) * 265;
    cover(
      scene,
      movie,
      x,
      870 + row * 225,
      230,
      total > 3 ? 320 : 440,
      [-9, 5, -4, 6, -6, 8][i],
      7,
    );
  });
  if (!total) {
    burst(c, 540, 1100, 190, p.accent, 8, 0.4);
    label(c, "ТВОЯ ИСТОРИЯ УЖЕ НАЧАЛАСЬ", 540, 1370, p.ink, 880, "center");
  }
  rect(c, 72, 1430, 936, 142, p.accent, 8);
  lines(
    c,
    "И все эти истории — твои.",
    540,
    1490,
    830,
    48,
    p.ink,
    2,
    "center",
    display,
  );
}
function time(scene: Scene) {
  const { c, data, colors: p } = scene;
  // Perspective projector beam, not another glowing ring.
  const light = c.createLinearGradient(0, 350, 0, 1410);
  light.addColorStop(0, p.accent + "00");
  light.addColorStop(0.6, p.accent + "30");
  light.addColorStop(1, p.ink + "bb");
  c.fillStyle = light;
  c.beginPath();
  c.moveTo(-200, 260);
  c.lineTo(1280, 260);
  c.lineTo(540, 1420);
  c.closePath();
  c.fill();
  for (let i = 0; i < 8; i++)
    stroke(
      c,
      [
        [540, 1420],
        [-160 + i * 200, 350],
      ],
      p.ink + "12",
      2,
    );
  label(c, "ПРИГЛУШАЕМ СВЕТ. НАЧИНАЕТСЯ КИНО.", 90, 250, p.ink);
  headline(c, "Ты был в других\nмирах целых", p.ink, 400, 68, 2);
  number(c, n(data.hours), 540, 1010, 500, p.ink, 890);
  label(
    c,
    yearbookNoun(data.hours, "час", "часа", "часов").toUpperCase(),
    540,
    1110,
    p.ink,
    800,
    "center",
  );
  text(
    c,
    `${n(data.minutes)} ${yearbookNoun(data.minutes, "минута", "минуты", "минут")} вне повседневности`,
    540,
    1215,
    35,
    p.ink,
    880,
    "center",
    body,
  );
  // A small viewer in a graphic cinema. Rows are decorative, not a count of people.
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 7; i++) {
      const x = 35 + i * 160 + (row % 2 ? -70 : 0),
        y = 1370 + row * 60;
      rect(c, x, y, 130, 90, row === 2 ? p.accent : p.secondary, 32);
      rect(c, x + 8, y + 55, 114, 14, p.background, 5);
    }
  circle(c, 540, 1328, 35, p.background);
  rect(c, 485, 1360, 110, 100, p.background, 42);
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
    filmFrame(c, 580 + i * 38, 500 + i * 25, 300, 410, p.ink);
    cover(scene, movie, 612 + i * 38, 520 + i * 25, 236, 365, 0);
  });
  if (!standalone.length) {
    filmFrame(c, 610, 555, 280, 340, p.ink);
    burst(c, 750, 725, 70, p.accent, 6, 0.4);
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
    rect(c, 620, 1110, 285, 350, p.accent, 30);
    stroke(
      c,
      [
        [655, 1150],
        [870, 1150],
        [870, 1380],
        [655, 1380],
        [655, 1150],
      ],
      p.ink,
      6,
    );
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
  label(c, "БИЛЕТ В ТВОЮ ВСЕЛЕННУЮ", 90, 260, p.ink);
  lines(
    c,
    name || "Кино без границ",
    90,
    400,
    900,
    94,
    p.ink,
    3,
    "left",
    display,
  );
  if (world === "portal") {
    circle(c, 820, 740, 90, p.secondary);
    arch(c, 270, 650, 540, 700, p.secondary);
    arch(c, 305, 685, 470, 665, p.accent);
    polygon(
      c,
      [
        [305, 1350],
        [540, 980],
        [775, 1350],
      ],
      "#39664b",
    );
    polygon(
      c,
      [
        [420, 1350],
        [540, 1080],
        [665, 1350],
      ],
      p.ink,
    );
    for (let i = 0; i < 9; i++) {
      const x = i * 145 - 40,
        y = 1000 + (i % 3) * 70;
      polygon(
        c,
        [
          [x, y + 400],
          [x + 60, y],
          [x + 120, y + 400],
        ],
        p.background,
      );
      stroke(
        c,
        [
          [x + 60, y + 40],
          [x + 60, y + 410],
        ],
        p.accent + "55",
        2,
      );
    }
  } else if (world === "cosmos") {
    for (let i = 0; i < 45; i++)
      circle(
        c,
        (i * 197 + 43) % 1080,
        660 + ((i * i * 37) % 670),
        i % 4 === 0 ? 4 : 2,
        p.ink,
      );
    circle(c, 560, 980, 270, p.secondary);
    circle(c, 470, 900, 200, p.background);
    c.save();
    c.translate(560, 980);
    c.rotate(-0.4);
    c.beginPath();
    c.ellipse(0, 0, 470, 125, 0, 0, Math.PI * 2);
    c.strokeStyle = p.accent;
    c.lineWidth = 22;
    c.stroke();
    c.restore();
    circle(c, 800, 710, 45, p.accent);
    polygon(
      c,
      [
        [150, 1280],
        [210, 1110],
        [270, 1280],
        [210, 1250],
      ],
      p.ink,
    );
  } else if (world === "curtain") {
    rect(c, 150, 680, 780, 650, "#1c1729", 360);
    for (let i = 0; i < 6; i++) {
      c.save();
      c.globalAlpha = 1 - i * 0.09;
      polygon(
        c,
        [
          [0 + i * 55, 620],
          [230 + i * 25, 620],
          [190 - i * 10, 1320],
          [i * 30, 1400],
        ],
        p.accent,
      );
      polygon(
        c,
        [
          [1080 - i * 55, 620],
          [850 - i * 25, 620],
          [890 + i * 10, 1320],
          [1080 - i * 30, 1400],
        ],
        p.accent,
      );
      c.restore();
    }
    burst(c, 540, 1000, 140, p.ink, 8, 0.32);
    rect(c, 360, 1300, 360, 35, p.secondary, 12);
  } else if (world === "noir") {
    for (let i = 0; i < 9; i++)
      polygon(
        c,
        [
          [-200, 700 + i * 100],
          [1150, 500 + i * 100],
          [1150, 540 + i * 100],
          [-200, 740 + i * 100],
        ],
        p.ink + "30",
      );
    circle(c, 540, 970, 245, p.accent);
    circle(c, 540, 970, 190, p.background);
    stroke(
      c,
      [
        [700, 1140],
        [880, 1320],
      ],
      p.accent,
      70,
    );
    rect(c, 465, 860, 150, 200, p.ink, 10);
    rect(c, 450, 840, 180, 20, p.accent);
  } else if (world === "sunrise") {
    burst(c, 540, 1010, 400, p.accent, 16, 0.82, 0.1);
    circle(c, 540, 1010, 245, p.ink);
    c.beginPath();
    c.arc(540, 1010, 130, 0.15, Math.PI - 0.15);
    c.strokeStyle = p.background;
    c.lineWidth = 13;
    c.stroke();
    circle(c, 455, 930, 18, p.background);
    circle(c, 625, 930, 18, p.background);
  } else {
    for (let i = 0; i < 5; i++)
      rect(
        c,
        130 + i * 175,
        750 + (i % 2) * 100,
        130,
        500 - (i % 2) * 100,
        i % 2 ? p.secondary : p.accent,
        65,
      );
    polygon(
      c,
      [
        [425, 900],
        [425, 1210],
        [705, 1055],
      ],
      p.background,
    );
  }
  const genres = data.topGenres.slice(0, 3);
  genres.forEach((item, i) => {
    const y = 1405 + i * 66;
    rect(c, 90, y - 40, 900, 57, p.ink + "15", 28);
    text(c, item.name, 120, y, 30, p.ink, 730, "left", body);
    text(c, n(item.count), 960, y, 30, p.ink, 95, "right", body);
  });
  if (!genres.length)
    lines(
      c,
      "У этой истории ещё нет жанровых границ.",
      540,
      1480,
      850,
      40,
      p.ink,
      2,
    );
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
  rect(c, -375, -430, 750, 900, "#fff9e9", 6);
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
  confetti(c, [p.accent, p.secondary], 13, 38);
  headline(
    c,
    rated.length ? "Твой личный\nкаст мечты." : "Главная роль\nещё свободна.",
    p.ink,
    300,
    78,
    2,
  );
  // The actual personal rating leaders form a podium; no invented silver/bronze winners.
  const podium = [
    { x: 360, y: 550, w: 360, h: 510, base: 1060 },
    { x: 105, y: 760, w: 230, h: 340, base: 1100 },
    { x: 745, y: 800, w: 230, h: 340, base: 1140 },
  ];
  [2, 1, 0].forEach((i) => {
    const item = rated[i],
      box = podium[i];
    if (!item) return;
    cover(scene, item, box.x, box.y, box.w, box.h, (i - 1) * 3, 6);
    rect(c, box.x, box.base, box.w, 1270 - box.base, p.secondary, 4);
    number(
      c,
      String(i + 1),
      box.x + box.w / 2,
      1240,
      i === 0 ? 130 : 85,
      p.accent,
      box.w - 20,
    );
  });
  if (rated[0]) {
    burst(c, 835, 630, 95, p.accent, 12, 0.82);
    text(
      c,
      `★ ${n(rated[0].rating)}`,
      835,
      645,
      40,
      p.ink,
      150,
      "center",
      body,
    );
  } else {
    arch(c, 300, 620, 480, 630, p.secondary);
    burst(c, 540, 960, 115, p.accent, 5, 0.45);
  }
  lines(
    c,
    rated[0]?.title ||
      "Поставь оценку любимой истории — и она займёт своё место.",
    540,
    1360,
    900,
    40,
    p.ink,
    3,
    "center",
    display,
  );
  label(c, "ТВОЙ ВКУС. ТВОИ ПРАВИЛА.", 540, 1560, p.ink, 900, "center");
}
function runtime(scene: Scene) {
  const { c, data, colors: p } = scene,
    top = data.facts?.topTime || [],
    lead = top[0];
  // A separate mint marathon poster, not a second column on the ratings podium.
  for (let i = 0; i < 13; i++) {
    rect(c, 0, i * 160, 24, 80, p.secondary);
    rect(c, 1056, i * 160, 24, 80, p.secondary);
  }
  headline(c, "Из этой истории\nне хотелось уходить.", p.ink, 300, 67, 2);
  if (lead) {
    cover(scene, lead, 135, 570, 420, 630, -4, 9);
    circle(c, 785, 755, 155, p.accent);
    circle(c, 785, 755, 130, p.background);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      stroke(
        c,
        [
          [785 + Math.sin(a) * 108, 755 - Math.cos(a) * 108],
          [785 + Math.sin(a) * 121, 755 - Math.cos(a) * 121],
        ],
        p.ink,
        5,
      );
    }
    stroke(
      c,
      [
        [785, 670],
        [785, 755],
        [855, 785],
      ],
      p.ink,
      12,
    );
    number(c, n(lead.minutes / 60), 785, 1080, 205, p.ink, 340);
    lines(c, "ч · по каталогу", 785, 1150, 330, 31, p.ink, 2);
    lines(c, lead.title, 90, 1320, 900, 42, p.ink, 2, "left", display);
    top.slice(1, 5).forEach((item, i) => {
      const y = 1440 + i * 50;
      text(c, `${i + 2}. ${item.title}`, 90, y, 29, p.ink, 700, "left", body);
      text(
        c,
        `${n(item.minutes / 60)} ч`,
        990,
        y,
        29,
        p.ink,
        150,
        "right",
        body,
      );
    });
  } else {
    arch(c, 275, 650, 530, 700, p.accent);
    circle(c, 540, 970, 115, p.secondary);
    lines(
      c,
      "Время по отдельным историям пока не собрано.",
      540,
      1460,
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
    rect(c, x, y, 210, 135, active ? p.accent : p.secondary, 10);
    text(c, labels[i], x + 20, y + 35, 23, p.ink, 170, "left", body);
    text(c, n(value), x + 20, y + 105, 50, p.ink, 170, "left", display);
    if (active) burst(c, x + 185, y + 17, 22, p.ink, 6, 0.45);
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
    quests = data.facts?.completedChallenges.slice(0, 3) || [];
  confetti(c, [p.secondary, p.accent, p.ink], 33, 55);
  headline(
    c,
    data.challengesCompleted
      ? "Вызов принят.\nИ пройден!"
      : "Приключение\nтолько начинается.",
    p.ink,
    300,
    75,
    2,
  );
  text(
    c,
    `${n(data.challengesCompleted)} ${yearbookNoun(data.challengesCompleted, "челлендж", "челленджа", "челленджей")} · +${n(data.challengeXP)} XP`,
    90,
    530,
    42,
    p.ink,
    900,
    "left",
    display,
  );
  const earned = data.challengesCompleted > 0;
  if (earned && quests.length) {
    const spots =
      quests.length === 1
        ? [[540, 990, 280]]
        : quests.length === 2
          ? [
              [340, 840, 195],
              [750, 1170, 195],
            ]
          : [
              [320, 760, 175],
              [770, 1000, 175],
              [320, 1260, 175],
            ];
    quests.forEach((quest, i) => {
      const [x, y, r] = spots[i];
      burst(c, x + 7, y + 14, r, p.ink, 12, 0.85);
      burst(c, x, y, r, i % 2 ? p.secondary : p.accent, 12, 0.85);
      circle(c, x, y, r * 0.74, p.ink);
      stroke(
        c,
        [
          [x - r * 0.35, y],
          [x - r * 0.05, y + r * 0.24],
          [x + r * 0.4, y - r * 0.3],
        ],
        p.secondary,
        18,
      );
      lines(
        c,
        quest.title,
        x,
        y + r + 52,
        quests.length === 1 ? 880 : 420,
        quests.length === 1 ? 40 : 28,
        p.ink,
        2,
        "center",
        display,
      );
    });
  } else if (earned) {
    burst(c, 540, 1010, 300, p.accent, 12, 0.8);
    number(c, n(data.challengesCompleted), 540, 1110, 280, p.ink, 550);
    label(c, "ТВОЯ КОЛЛЕКЦИЯ ПОБЕД", 540, 1460, p.ink, 880, "center");
  } else {
    rect(c, 160, 700, 760, 700, p.secondary, 24);
    stroke(
      c,
      [
        [160, 850],
        [920, 850],
      ],
      p.ink,
      4,
    );
    burst(c, 540, 1090, 155, p.accent, 8, 0.7);
    stroke(
      c,
      [
        [490, 1090],
        [590, 1090],
        [550, 1050],
        [590, 1090],
        [550, 1130],
      ],
      p.ink,
      13,
    );
    lines(
      c,
      "Новый квест. Новый повод открыть кино.",
      540,
      1490,
      850,
      45,
      p.ink,
      2,
      "center",
      display,
    );
  }
}
function summary(scene: Scene) {
  const { c, data, colors: p } = scene;
  polygon(
    c,
    [
      [0, 0],
      [1080, 0],
      [1080, 580],
      [0, 670],
    ],
    p.accent,
  );
  headline(c, "Это было\nтвоё кино.", p.ink, 300, 92, 2);
  label(c, `${data.year} / ЛИЧНАЯ ПРЕМЬЕРА`, 90, 560, p.ink);
  const posters = data.posters.slice(0, 5),
    left = (1080 - (posters.length * 168 + (posters.length - 1) * 15)) / 2;
  posters.forEach((item, i) =>
    cover(scene, item, left + i * 183, 700, 168, 310, 0, 4),
  );
  if (posters.length) {
    tape(c, left + 70, 699, 150, p.secondary, -0.1);
    tape(c, left + (posters.length - 1) * 183 + 100, 1010, 140, p.accent, 0.1);
  }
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
