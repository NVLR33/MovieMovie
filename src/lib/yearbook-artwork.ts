import type { WrappedData } from "@/components/profile/wrapped-experience";
import { wrappedPosterSource } from "./wrapped-poster";
import type { WrappedTitle } from "./wrapped-facts";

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
  | "months"
  | "achievements"
  | "summary";
export const YEARBOOK_THEMES = [
  {
    id: "premiere",
    label: "Премьера",
    bg: "#080a0e",
    ink: "#fff9ee",
    accent: "#ff9a45",
    sticker: "#75e4d1",
  },
  {
    id: "afterglow",
    label: "Послесвечение",
    bg: "#10091b",
    ink: "#fff5ff",
    accent: "#d163ff",
    sticker: "#ff9bc9",
  },
  {
    id: "matinee",
    label: "Матине",
    bg: "#051714",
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
  let line = "";
  for (const word of value.trim().split(/\s+/)) {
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
  rows.slice(0, max).forEach((row, index) => {
    if (index === max - 1 && rows.length > max) {
      while (row && c.measureText(row + "…").width > width)
        row = row.slice(0, -1);
      row += "…";
    }
    text(c, row, x, y + index * size * 1.27, size, color, width, align, face);
  });
}
function numeral(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  width = 850,
  metallic = false,
) {
  c.save();
  c.font = `500 ${size}px "Rubik Variable",sans-serif`;
  const scale = Math.min(0.66, width / Math.max(1, c.measureText(value).width));
  c.translate(x, y);
  c.scale(scale, 1);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  if (metallic) {
    for (let depth = 30; depth > 0; depth--) {
      c.fillStyle = depth % 5 === 0 ? "#522e1e" : "#95542e";
      c.fillText(value, depth, depth * 0.8);
    }
    const metal = c.createLinearGradient(0, -size, 0, 10);
    metal.addColorStop(0, "#fff0cc");
    metal.addColorStop(0.45, "#e4a05a");
    metal.addColorStop(0.52, "#fff1cb");
    metal.addColorStop(0.72, "#ab612d");
    metal.addColorStop(1, "#f4c484");
    c.fillStyle = metal;
  } else c.fillStyle = color;
  c.fillText(value, 0, 0);
  c.restore();
}
function glow(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + "65");
  g.addColorStop(0.45, color + "20");
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, 1920);
}
function lens(c: Ctx, accent: string, secondary: string, cy = 860) {
  c.save();
  const g = c.createLinearGradient(0, cy - 600, 0, cy + 600);
  g.addColorStop(0, secondary);
  g.addColorStop(0.48, "#123238");
  g.addColorStop(1, accent);
  c.strokeStyle = g;
  c.lineWidth = 80;
  c.filter = "blur(22px)";
  c.beginPath();
  c.ellipse(540, cy, 520, 600, -0.2, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 16;
  c.filter = "blur(3px)";
  c.globalAlpha = 0.6;
  c.stroke();
  c.restore();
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
async function cover(
  c: Ctx,
  data: WrappedData,
  movie: WrappedTitle | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  missing: string[],
  radius = 12,
) {
  const img = await image(data, wrappedPosterSource(movie));
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.clip();
  if (img) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    c.drawImage(
      img,
      x + (w - img.naturalWidth * scale) / 2,
      y + (h - img.naturalHeight * scale) / 2,
      img.naturalWidth * scale,
      img.naturalHeight * scale,
    );
  } else {
    rect(c, x, y, w, h, "#20212d");
    lines(
      c,
      movie?.title || "Твоя следующая история",
      x + w / 2,
      y + h * 0.43,
      w - 28,
      Math.min(25, w / 7),
      "#fff5e8",
      3,
    );
    if (movie && !missing.includes(movie.title)) missing.push(movie.title);
  }
  c.restore();
}
function separator(c: Ctx, y: number) {
  rect(c, 90, y, 900, 1, "#ffffff25");
}

/** The viewer and share studio use this same portrait artwork. Other formats contain it, never crop facts. */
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
  const palette =
    YEARBOOK_THEMES.find((item) => item.id === theme) || YEARBOOK_THEMES[0];
  const { width, height } = YEARBOOK_FORMATS[format];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas недоступен");
  rect(c, 0, 0, width, height, palette.bg);
  const scale = height / 1920,
    offset = (width - 1080 * scale) / 2;
  c.save();
  c.translate(offset, 0);
  c.scale(scale, scale);
  const primary =
    theme === "premiere"
      ? {
          intro: "#e59b54",
          time: "#ff9b52",
          watches: "#f68c3f",
          genre: "#4bd2af",
          first: "#b964fb",
          movie: "#f6a14f",
          months: "#6098ed",
          achievements: "#b3db55",
          summary: "#f69a4c",
        }[card]
      : palette.accent;
  const secondary =
    theme === "premiere"
      ? card === "first"
        ? "#dd48be"
        : card === "genre"
          ? "#72b1f4"
          : "#2cced2"
      : palette.sticker;
  glow(c, 950, 350, 1000, primary);
  glow(c, 70, 1450, 750, secondary);
  const ink = palette.ink,
    muted = "#e1ded9",
    facts = data.facts;
  if (["time", "watches", "genre", "achievements"].includes(card))
    lens(c, primary, secondary, card === "genre" ? 880 : 900);
  if (["first", "movie", "summary"].includes(card)) {
    c.save();
    const beam = c.createLinearGradient(0, 180, 0, 1700);
    beam.addColorStop(0, primary + "66");
    beam.addColorStop(1, primary + "00");
    c.filter = "blur(22px)";
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(380, 80);
    c.lineTo(700, 80);
    c.lineTo(1080, 1700);
    c.lineTo(0, 1700);
    c.closePath();
    c.fill();
    c.restore();
  }
  const head = (value: string) =>
    lines(c, value, 540, 290, 890, 58, ink, 3, "center", display);
  const note = (value: string, y = 1530) =>
    lines(c, value, 540, y, 875, 30, muted, 3);
  if (card === "intro") {
    text(c, "ТВОЙ ГОД В КИНО", 540, 270, 35, ink, 880, "center", body);
    numeral(c, String(data.year), 540, 710, 430, ink, 850, true);
    const posters = data.posters.slice(0, 6);
    const columns = Math.min(posters.length, 3);
    await Promise.all(
      posters.map((movie, i) => {
        const row = Math.floor(i / 3),
          count = Math.min(3, posters.length - row * 3);
        const total = count * 250 + (count - 1) * 30;
        return cover(
          c,
          data,
          movie,
          (1080 - total) / 2 + (i % 3) * 280,
          columns === posters.length ? 850 : 800 + row * 310,
          250,
          columns === posters.length ? 420 : 345,
          missing,
        );
      }),
    );
    rect(c, 100, 1390, 880, 185, "#090a0edb", 24);
    lines(
      c,
      "Истории, которые выбрал ты.",
      540,
      1460,
      800,
      48,
      ink,
      2,
      "center",
      display,
    );
    text(
      c,
      "СМОТРИ. ВСПОМИНАЙ. ЗАБИРАЙ СЕБЕ.",
      540,
      1608,
      23,
      ink,
      900,
      "center",
      body,
    );
  } else if (card === "time") {
    head("Столько часов ты подарил кино");
    numeral(c, n(data.hours), 540, 1010, 560, ink);
    text(c, "ЧАСОВ ДРУГИХ МИРОВ", 540, 1115, 35, ink, 900, "center", body);
    note(
      `${n(data.minutes)} минут историй. Примерно ${n(data.days)} суток по хронометражу каталога.`,
      1350,
    );
    text(
      c,
      "Расчёт по длительности материалов, не таймер просмотра.",
      540,
      1555,
      22,
      muted,
      900,
      "center",
      body,
    );
  } else if (card === "watches") {
    head("Ты не просто смотрел. Ты проживал истории.");
    if (facts) {
      numeral(c, n(facts.standaloneMarks), 540, 850, 400, ink);
      text(
        c,
        "ОТМЕТОК ОТДЕЛЬНЫХ ИСТОРИЙ",
        540,
        930,
        29,
        ink,
        900,
        "center",
        body,
      );
      numeral(c, n(facts.episodicMarks), 540, 1300, 330, ink);
      text(
        c,
        "ОТМЕТОК СЕРИАЛЬНЫХ МАТЕРИАЛОВ",
        540,
        1380,
        28,
        ink,
        900,
        "center",
        body,
      );
      note(
        "Сериалы считаем по отметкам материала — не выдаём их за просмотренные эпизоды.",
        1500,
      );
    } else {
      numeral(c, n(data.watches), 540, 1040, 560, ink);
      text(c, "ОТМЕТОК «ПРОСМОТРЕНО»", 540, 1140, 34, ink, 900, "center", body);
      note(
        `${n(data.uniqueMovies)} уникальных материалов. Повторные отметки тоже часть истории.`,
        1390,
      );
    }
  } else if (card === "first") {
    const first = facts?.firstWatch;
    head("С этого начался твой киногод");
    if (first) {
      await cover(c, data, first, 240, 450, 600, 850, missing, 16);
      lines(c, first.title, 540, 1395, 900, 43, ink, 2, "center", display);
      const date = new Date(first.date).toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      });
      note(`${date} — первая отметка «Просмотрено» в ${data.year} году.`, 1545);
    } else {
      numeral(c, String(data.year), 540, 950, 390, ink);
      note(
        "Дата первого просмотра пока недоступна. Новые итоги собираются только из твоих отметок.",
        1260,
      );
    }
  } else if (card === "genre") {
    head("У твоего вкуса есть своя вселенная");
    const genre = data.topGenres[0];
    lines(
      c,
      genre?.name || "Вне жанров",
      540,
      700,
      900,
      95,
      ink,
      3,
      "center",
      display,
    );
    text(c, "ТВОЙ ЛЮБИМЫЙ ЖАНР", 540, 1090, 27, ink, 880, "center", body);
    const genres = data.topGenres.slice(0, 4);
    genres.forEach((item, i) => {
      const y = 1215 + i * 88;
      text(c, `${i + 1}. ${item.name}`, 110, y, 31, ink, 710, "left", body);
      text(c, n(item.count), 970, y, 31, ink, 130, "right", body);
    });
    if (!genres.length)
      note(
        "В просмотренных материалах пока недостаточно данных о жанрах.",
        1310,
      );
  } else if (card === "movie") {
    const rated = facts?.topRated || (data.bestMovie ? [data.bestMovie] : []);
    const timed = facts?.topTime || [];
    head("Твой личный топ. Без чужого мнения.");
    await Promise.all([
      cover(c, data, rated[0], 90, 480, 425, 560, missing),
      cover(c, data, timed[0] || data.bestMovie, 565, 480, 425, 560, missing),
    ]);
    text(c, "ПО ТВОИМ ОЦЕНКАМ", 90, 1115, 27, ink, 425, "left", body);
    text(c, "ПО ВРЕМЕНИ В КАТАЛОГЕ", 565, 1115, 24, ink, 425, "left", body);
    rated.slice(0, 5).forEach((item, i) => {
      text(c, item.title, 90, 1185 + i * 62, 28, ink, 320, "left", body);
      text(
        c,
        `★ ${n(item.rating)}`,
        515,
        1185 + i * 62,
        25,
        "#b7ef8b",
        105,
        "right",
        body,
      );
    });
    timed.slice(0, 5).forEach((item, i) => {
      text(c, item.title, 565, 1185 + i * 62, 28, ink, 310, "left", body);
      text(
        c,
        `${n(Math.round(item.minutes / 60))} ч`,
        990,
        1185 + i * 62,
        25,
        ink,
        105,
        "right",
        body,
      );
    });
    if (!rated.length)
      lines(
        c,
        "Пока без оценённого фаворита",
        90,
        1200,
        405,
        30,
        ink,
        3,
        "left",
      );
    if (!timed.length)
      lines(
        c,
        "Время по материалам пока недоступно",
        565,
        1200,
        405,
        30,
        ink,
        3,
        "left",
      );
    text(
      c,
      "Текущие оценки · время с учётом повторов и длительности сериала в каталоге",
      540,
      1550,
      21,
      muted,
      900,
      "center",
      body,
    );
  } else if (card === "months") {
    head("У этого года был свой ритм");
    lines(
      c,
      data.bestMonth?.name || "Твой месяц ещё впереди",
      540,
      650,
      900,
      98,
      ink,
      3,
      "center",
      display,
    );
    text(
      c,
      `${n(data.bestMonth?.count || 0)} отметок в самом активном месяце`,
      540,
      860,
      33,
      ink,
      900,
      "center",
      body,
    );
    const max = Math.max(...data.months, 1);
    const labels = ["Я", "Ф", "М", "А", "М", "И", "И", "А", "С", "О", "Н", "Д"];
    data.months.slice(0, 12).forEach((value, i) => {
      const x = 105 + i * 74,
        h = (value / max) * 380;
      rect(
        c,
        x,
        1380 - h,
        50,
        Math.max(h, 2),
        value === max ? primary : "#ffffff88",
        8,
      );
      text(c, n(value), x + 25, 1350 - h, 19, ink, 65, "center", body);
      text(c, labels[i], x + 25, 1440, 22, ink, 60, "center", body);
    });
    note(
      "Ритм по датам отметок. Реальные даты просмотра могут отличаться.",
      1540,
    );
  } else if (card === "achievements") {
    head(
      data.challengesCompleted
        ? "Ты выходил за рамки привычного"
        : "Следующий квест ещё впереди",
    );
    numeral(c, n(data.challengesCompleted), 540, 950, 500, ink);
    text(c, "ЗАВЕРШЁННЫХ ЧЕЛЛЕНДЖЕЙ", 540, 1050, 31, ink, 900, "center", body);
    text(
      c,
      `+${n(data.challengeXP)} XP`,
      540,
      1210,
      68,
      ink,
      900,
      "center",
      display,
    );
    const quests = facts?.completedChallenges.slice(0, 3) || [];
    quests.forEach((quest, i) => {
      text(c, quest.title, 540, 1340 + i * 75, 30, ink, 875, "center", body);
    });
    if (!quests.length)
      note(
        data.challengesCompleted
          ? "Опыт за завершённые задания. Это твои настоящие награды."
          : "Никаких выдуманных наград. Новую историю можно начать с одного задания.",
        1390,
      );
  } else {
    head(`Это был твой ${data.year}-й`);
    const posters = data.posters.slice(0, 5);
    await Promise.all(
      posters.map((movie, i) =>
        cover(
          c,
          data,
          movie,
          (1080 - (posters.length * 168 + (posters.length - 1) * 15)) / 2 +
            i * 183,
          455,
          168,
          310,
          missing,
          8,
        ),
      ),
    );
    const rows: [[string, string], [string, string], [string, string]] = [
      ["Просмотров", n(data.watches)],
      ["Часов кино", n(data.hours)],
      [
        "Средняя оценка",
        data.averageRating === null ? "—" : n(data.averageRating),
      ],
    ];
    rows.forEach(([label, value], i) => {
      const y = 930 + i * 140;
      text(c, label, 100, y, 38, ink, 620, "left", body);
      text(c, value, 980, y, 64, ink, 340, "right", display);
      separator(c, y + 40);
    });
    text(c, "ЖАНР ГОДА", 540, 1385, 25, muted, 900, "center", body);
    lines(
      c,
      data.topGenres[0]?.name || "Вне жанров",
      540,
      1475,
      900,
      57,
      ink,
      2,
      "center",
      display,
    );
  }
  if (showName)
    text(c, `@${data.username}`, 90, 1645, 23, ink, 850, "left", body);
  text(c, "moviemovie", 90, 1700, 27, ink, 550, "left", display);
  text(c, `МОЙ КИНОГОД / ${data.year}`, 990, 1700, 20, ink, 420, "right", body);
  c.restore();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Не удалось создать PNG")),
      "image/png",
    ),
  );
}
