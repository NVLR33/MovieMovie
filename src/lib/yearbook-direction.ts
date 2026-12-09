import type { YearbookCard, YearbookTheme } from "./yearbook-artwork";

export type GenreWorld =
  | "portal"
  | "cosmos"
  | "noir"
  | "curtain"
  | "sunrise"
  | "cinema";
export function yearbookGenreWorld(genre: string): GenreWorld {
  if (/фэнтези|сказк/i.test(genre)) return "portal";
  if (/фантаст|космос/i.test(genre)) return "cosmos";
  if (/детектив|триллер|криминал|ужас/i.test(genre)) return "noir";
  if (/драма|мелодрама|роман/i.test(genre)) return "curtain";
  if (/комеди|семейн|приключен/i.test(genre)) return "sunrise";
  return "cinema";
}
export type YearbookDirection = {
  background: string;
  ink: string;
  accent: string;
  secondary: string;
  scene: string;
};
// High-contrast festival stock, not a pastel illustration palette.
const directions: Record<YearbookCard, YearbookDirection> = {
  intro: {
    background: "#16090c",
    ink: "#fff5e5",
    accent: "#ff3b24",
    secondary: "#8e1e19",
    scene: "premiere-wall",
  },
  time: {
    background: "#080d16",
    ink: "#fff4d6",
    accent: "#ffb52e",
    secondary: "#222d46",
    scene: "projector-theatre",
  },
  watches: {
    background: "#123ccc",
    ink: "#fff9ec",
    accent: "#ff4b24",
    secondary: "#091b53",
    scene: "double-feature",
  },
  genre: {
    background: "#071c1b",
    ink: "#f3ffea",
    accent: "#89ff39",
    secondary: "#193d35",
    scene: "genre-world",
  },
  first: {
    background: "#e5d4b5",
    ink: "#291a18",
    accent: "#9f2118",
    secondary: "#b9a17b",
    scene: "first-ticket",
  },
  movie: {
    background: "#11100e",
    ink: "#fff5db",
    accent: "#ffcc55",
    secondary: "#4c3920",
    scene: "personal-premiere",
  },
  runtime: {
    background: "#300c16",
    ink: "#fff1dd",
    accent: "#ff603d",
    secondary: "#5e2332",
    scene: "marathon-poster",
  },
  months: {
    background: "#ed4b18",
    ink: "#fff5dd",
    accent: "#ffdc48",
    secondary: "#7b220e",
    scene: "calendar-party",
  },
  achievements: {
    background: "#151914",
    ink: "#f2f5df",
    accent: "#d5ff40",
    secondary: "#384329",
    scene: "quest-collection",
  },
  summary: {
    background: "#111014",
    ink: "#fff4df",
    accent: "#f44429",
    secondary: "#422326",
    scene: "keepsake-poster",
  },
};
/** Every palette retains dark, saturated and tactile-paper chapters. */
export function yearbookDirection(
  card: YearbookCard,
  theme: YearbookTheme,
  genre = "",
): YearbookDirection {
  let result = { ...directions[card] };
  if (theme === "afterglow") {
    const backgrounds: Record<YearbookCard, string> = {
      intro: "#1c092e",
      time: "#0d0a18",
      watches: "#5623c7",
      genre: "#17102b",
      first: "#ddd0df",
      movie: "#160f21",
      runtime: "#270c2d",
      months: "#8c1cba",
      achievements: "#181122",
      summary: "#150c21",
    };
    result = {
      ...result,
      background: backgrounds[card],
      accent: card === "first" ? "#74244c" : "#ff65cb",
      secondary: card === "first" ? "#af97af" : "#512365",
    };
  }
  if (theme === "matinee") {
    const backgrounds: Record<YearbookCard, string> = {
      intro: "#071e21",
      time: "#07151b",
      watches: "#00666d",
      genre: "#082b2a",
      first: "#d6dcc5",
      movie: "#101d19",
      runtime: "#073538",
      months: "#00796e",
      achievements: "#12241c",
      summary: "#081d1c",
    };
    result = {
      ...result,
      background: backgrounds[card],
      accent: card === "first" ? "#1d594c" : "#d5ff42",
      secondary: card === "first" ? "#9eae8e" : "#22483e",
    };
  }
  if (card === "genre") {
    const world = yearbookGenreWorld(genre);
    const colors: Record<GenreWorld, [string, string, string]> = {
      portal: ["#071c16", "#f3ffdc", "#9aff38"],
      cosmos: ["#080c29", "#f3f3ff", "#626dff"],
      noir: ["#100e14", "#fff0dd", "#ff363c"],
      curtain: ["#300610", "#fff3d9", "#ff5b35"],
      sunrise: ["#78200d", "#fff3d7", "#ffbd24"],
      cinema: ["#071c25", "#f0fff9", "#25e1ff"],
    };
    const [background, ink, accent] = colors[world];
    result = { ...result, background, ink, accent, scene: `genre-${world}` };
  }
  return result;
}
export const YEARBOOK_METHODS: Record<YearbookCard, string> = {
  intro:
    "Постеры — только из твоих просмотров выбранного года. Свет и плёночная фактура — оформление и не обозначают статистику.",
  time: "Время рассчитано по хронометражу каталога, с учётом повторных отметок. Для сериала используется длительность серии × число серий в каталоге (или одна, если число неизвестно). Это не таймер просмотра.",
  watches:
    "Считаем отметки «Просмотрено» за выбранный UTC-год. Фильмы включают полнометражную анимацию и аниме. Сериалы — отметки сериальных материалов, не отдельные эпизоды. Повторные отметки учитываются.",
  genre:
    "Жанры считаются по отмеченным материалам, включая повторы. У материала может быть несколько жанров. Световая сцена — абстрактное оформление любимого жанра, не кадр из фильма и не постеры этого жанра.",
  first:
    "Это первая по дате отметка «Просмотрено» в выбранном UTC-году, а не обязательно твой первый просмотр в жизни.",
  movie:
    "Пьедестал — текущие личные оценки на материалах, отмеченных в выбранном году. Время — оценка по каталогу с учётом повторов, не измеренная длительность просмотра.",
  runtime:
    "Лидеры по расчётному времени: хронометраж каталога с учётом повторных отметок. Для сериалов учитывается каталожное число серий. Это не измеренное время воспроизведения.",
  months:
    "Календарь строится по датам отметок в UTC. Реальные даты просмотра могут отличаться. При равенстве выделяем первый из самых активных месяцев.",
  achievements:
    "Показываем челленджи выбранного года с полученной наградой и их XP. Оформление наград не добавляет новые награды аккаунта.",
  summary:
    "Личные итоги выбранного UTC-года: отметки просмотра, расчётные часы по каталогу и текущие оценки просмотренных материалов. Скрыть имя можно в «Оформлении».",
};

export function yearbookNoun(
  value: number,
  one: string,
  few: string,
  many: string,
) {
  const v = Math.abs(Math.trunc(value));
  return v % 100 >= 11 && v % 100 <= 14
    ? many
    : v % 10 === 1
      ? one
      : v % 10 >= 2 && v % 10 <= 4
        ? few
        : many;
}
