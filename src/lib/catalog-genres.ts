/** Shared quick tiles and precise genre options. Formats remain a separate filter. */
export const CATALOG_GENRES = [
  { value: 'Все жанры', ru: 'Все жанры', en: 'All genres' },
  { value: 'Драма', ru: 'Драмы', en: 'Drama' },
  { value: 'Комедия', ru: 'Комедии', en: 'Comedy' },
  { value: 'Боевик', ru: 'Боевики', en: 'Action' },
  { value: 'Триллер', ru: 'Триллеры', en: 'Thrillers' },
  { value: 'Приключения', ru: 'Приключения', en: 'Adventure' },
  { value: 'Фантастика', ru: 'Фантастика', en: 'Sci-fi' },
  { value: 'Фэнтези', ru: 'Фэнтези', en: 'Fantasy' },
  { value: 'Детектив', ru: 'Детективы', en: 'Mystery' },
  { value: 'Ужасы', ru: 'Ужасы', en: 'Horror' },
  { value: 'Мелодрама', ru: 'Мелодрамы', en: 'Romance' },
  { value: 'Семейный', ru: 'Семейные', en: 'Family' },
  { value: 'Исторический', ru: 'Исторические', en: 'Historical' },
  { value: 'Биография', ru: 'Биографии', en: 'Biography' },
  { value: 'Документальный', ru: 'Документальные', en: 'Documentary' },
  { value: 'Криминал', ru: 'Криминал', en: 'Crime' },
  { value: 'Военный', ru: 'Военные', en: 'War' },
  { value: 'Музыка', ru: 'Музыка', en: 'Music' },
  { value: 'Мюзикл', ru: 'Мюзиклы', en: 'Musicals' },
  { value: 'Спорт', ru: 'Спорт', en: 'Sport' },
  { value: 'Вестерн', ru: 'Вестерны', en: 'Westerns' },
];

/** Include every actual catalogue token and a selected deep-link genre, without case duplicates. */
export function catalogGenreChoices(available: readonly string[], selected = 'Все жанры') {
  const choices = CATALOG_GENRES.map(item => ({ ...item }));
  const seen = new Set(choices.map(item => item.value.toLocaleLowerCase()));
  const additional = [...available, selected].map(value => value.trim()).filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'ru'));
  for (const value of additional) {
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    choices.push({ value, ru: value, en: value });
  }
  return choices;
}
