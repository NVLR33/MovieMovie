export const CINEMA_YEAR_CHAPTERS = [
  { title: "Пролог", note: "Твой год. Как кино.", icon: "intro" },
  { title: "Время", note: "Часы в других мирах", icon: "time" },
  { title: "Истории", note: "Твоя коллекция впечатлений", icon: "watches" },
  { title: "Жанры", note: "Что тебя увлекало", icon: "genres" },
  { title: "Первый сеанс", note: "С чего начался твой киногод", icon: "first" },
  { title: "Личные топы", note: "Твои оценки. Твой пьедестал.", icon: "best" },
  {
    title: "Не хотелось уходить",
    note: "Истории, которым ты подарил больше времени",
    icon: "runtime",
  },
  { title: "Ритм года", note: "Двенадцать месяцев в кино", icon: "months" },
  { title: "Челленджи", note: "Завершённые задания", icon: "challenges" },
  { title: "Титры", note: "Карточка твоего киногода", icon: "final" },
] as const;
export function cinemaYears(current: number) {
  return Array.from(
    { length: Math.max(0, current - 1999) },
    (_, index) => current - index,
  );
}
export function cinemaYearStep(step: number) {
  return Number.isFinite(step)
    ? Math.max(0, Math.min(CINEMA_YEAR_CHAPTERS.length - 1, Math.floor(step)))
    : 0;
}
export function cinemaYearCard(
  step: number,
): import("./yearbook-artwork").YearbookCard {
  return (
    [
      "intro",
      "time",
      "watches",
      "genre",
      "first",
      "movie",
      "runtime",
      "months",
      "achievements",
      "summary",
    ] as const
  )[cinemaYearStep(step)];
}
