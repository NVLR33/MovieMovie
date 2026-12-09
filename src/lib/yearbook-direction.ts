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
const directions: Record<YearbookCard, YearbookDirection> = {
  intro: {
    background: "#ff724f",
    ink: "#301a39",
    accent: "#eff597",
    secondary: "#7852be",
    scene: "poster-confetti",
  },
  time: {
    background: "#17172f",
    ink: "#f1f6a0",
    accent: "#bfa0ef",
    secondary: "#f98565",
    scene: "projector-theatre",
  },
  watches: {
    background: "#bba2f0",
    ink: "#2c2042",
    accent: "#fa7952",
    secondary: "#f5ebbb",
    scene: "double-feature",
  },
  genre: {
    background: "#163c36",
    ink: "#eff8c6",
    accent: "#cef78a",
    secondary: "#ba9bf3",
    scene: "genre-world",
  },
  first: {
    background: "#f2e2c6",
    ink: "#393041",
    accent: "#be423b",
    secondary: "#736389",
    scene: "first-ticket",
  },
  movie: {
    background: "#f58c9f",
    ink: "#392045",
    accent: "#fff0ac",
    secondary: "#7854bd",
    scene: "personal-podium",
  },
  runtime: {
    background: "#8cd8d2",
    ink: "#243d4e",
    accent: "#ffe69d",
    secondary: "#f28b67",
    scene: "marathon-poster",
  },
  months: {
    background: "#a8c5f4",
    ink: "#243553",
    accent: "#ec6546",
    secondary: "#fcf0ce",
    scene: "calendar-party",
  },
  achievements: {
    background: "#e0ee8c",
    ink: "#253c32",
    accent: "#a986d4",
    secondary: "#f6a562",
    scene: "quest-collection",
  },
  summary: {
    background: "#f6ebd5",
    ink: "#37283d",
    accent: "#f5774c",
    secondary: "#ab91df",
    scene: "keepsake-poster",
  },
};
/** Distinct light/dark/colour chapters stay distinct in every export palette. */
export function yearbookDirection(
  card: YearbookCard,
  theme: YearbookTheme,
  genre = "",
): YearbookDirection {
  let result = { ...directions[card] };
  if (card === "genre") {
    const world = yearbookGenreWorld(genre);
    const colors: Record<GenreWorld, [string, string, string]> = {
      portal: ["#163c36", "#eff8c6", "#cef78a"],
      cosmos: ["#152b50", "#f3f1fc", "#f8c69b"],
      noir: ["#212e40", "#f6e6c7", "#ff885f"],
      curtain: ["#631c3a", "#ffe9c9", "#f8a8a0"],
      sunrise: ["#ffdd7e", "#44304c", "#ed7851"],
      cinema: ["#184a5b", "#edffd9", "#afe0d0"],
    };
    const [background, ink, accent] = colors[world];
    result = { ...result, background, ink, accent, scene: `genre-${world}` };
  }
  if (theme === "afterglow")
    result = {
      ...result,
      background:
        card === "time"
          ? "#27163a"
          : card === "genre"
            ? result.background
            : ["first", "summary"].includes(card)
              ? "#f2e3f4"
              : card === "watches"
                ? "#b5c9ef"
                : card === "months"
                  ? "#d9b5ec"
                  : card === "achievements"
                    ? "#f3c1cb"
                    : "#bfa1ec",
      accent: card === "time" ? "#f7a3ce" : "#f5c1df",
      secondary: "#6e469f",
    };
  if (theme === "matinee")
    result = {
      ...result,
      background:
        card === "time"
          ? "#0d333e"
          : card === "genre"
            ? result.background
            : ["first", "summary"].includes(card)
              ? "#e7f1d4"
              : card === "movie"
                ? "#a8dacc"
                : card === "intro"
                  ? "#b7e3b0"
                  : card === "months"
                    ? "#ddd9a6"
                    : card === "achievements"
                      ? "#c5dfef"
                      : "#b0dacc",
      accent: card === "time" ? "#c0f2cf" : "#f8e7a8",
      secondary: "#528a99",
    };
  return result;
}
export const YEARBOOK_METHODS: Record<YearbookCard, string> = {
  intro:
    "Постеры — только из твоих просмотров выбранного года. Декоративные звёзды и конфетти не обозначают статистику.",
  time: "Время рассчитано по хронометражу каталога, с учётом повторных отметок. Для сериала используется длительность серии × число серий в каталоге (или одна, если число неизвестно). Это не таймер просмотра.",
  watches:
    "Считаем отметки «Просмотрено» за выбранный UTC-год. Фильмы включают полнометражную анимацию и аниме. Сериалы — отметки сериальных материалов, не отдельные эпизоды. Повторные отметки учитываются.",
  genre:
    "Жанры считаются по отмеченным материалам, включая повторы. У материала может быть несколько жанров. Иллюстрация — оформление любимого жанра, не кадр из фильма.",
  first:
    "Это первая по дате отметка «Просмотрено» в выбранном UTC-году, а не обязательно твой первый просмотр в жизни.",
  movie:
    "Пьедестал — текущие личные оценки на материалах, отмеченных в выбранном году. Время — оценка по каталогу с учётом повторов, не измеренная длительность просмотра.",
  runtime:
    "Лидеры по расчётному времени: хронометраж каталога с учётом повторных отметок. Для сериалов учитывается каталожное число серий. Это не измеренное время воспроизведения.",
  months:
    "Календарь строится по датам отметок в UTC. Реальные даты просмотра могут отличаться. При равенстве выделяем первый из самых активных месяцев.",
  achievements:
    "Показываем челленджи выбранного года с полученной наградой и их XP. Иллюстрации значков — оформление, не новые награды аккаунта.",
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
