/** Shared by the server, pickers and rule summary. No private user data belongs here. */
export type ChoiceRules = {
  format: 'all' | 'feature' | 'series';
  maxMinutes: number;
  wantedGenres: string[];
  excludedGenres: string[];
};
export const DEFAULT_CHOICE_RULES: ChoiceRules = { format: 'all', maxMinutes: 0, wantedGenres: [], excludedGenres: [] };
const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
const features = new Set(['Фильм', 'Мультфильм', 'Аниме-фильм']);
const series = new Set(['Сериал', 'Мультсериал', 'Аниме-сериал']);
export type ChoiceRuleMaterial = { category: string | null; duration: number | null; episodes?: number | null; genre: string | null };

export function parseChoiceRules(value: unknown): ChoiceRules {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Нужен полный набор условий комнаты');
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !['format', 'maxMinutes', 'wantedGenres', 'excludedGenres'].includes(key))) throw new Error('Неизвестное условие комнаты');
  if (!['all', 'feature', 'series'].includes(input.format as string)) throw new Error('Выбери формат: любой, полный метр или сериал');
  if (typeof input.maxMinutes !== 'number' || !Number.isInteger(input.maxMinutes) || input.maxMinutes < 0 || input.maxMinutes > 600) throw new Error('Лимит времени: 0 (без лимита) или целое число минут от 1 до 600');
  const genres = (values: unknown): string[] => {
    if (!Array.isArray(values) || values.length > 10 || values.some(item => typeof item !== 'string' || !item.trim() || item.length > 60 || /[,\n\r\x00-\x1f]/.test(item))) throw new Error('В каждом списке нужно не больше 10 отдельных жанров длиной до 60 символов');
    const unique = new Map<string, string>();
    for (const value of values as string[]) unique.set(normalize(value), value.normalize('NFKC').trim().replace(/\s+/g, ' '));
    return [...unique.values()].sort((a, b) => normalize(a).localeCompare(normalize(b), 'ru'));
  };
  const wantedGenres = genres(input.wantedGenres), excludedGenres = genres(input.excludedGenres);
  if (wantedGenres.some(genre => excludedGenres.some(excluded => normalize(excluded) === normalize(genre)))) throw new Error('Один жанр нельзя одновременно выбрать и исключить');
  return { format: input.format as ChoiceRules['format'], maxMinutes: input.maxMinutes, wantedGenres, excludedGenres };
}

/** Reasons are about public catalog metadata, never about another member's history or votes. */
export function choiceRuleReasons(film: ChoiceRuleMaterial, rules: ChoiceRules): string[] {
  const reasons: string[] = [];
  const feature = features.has(film.category ?? ''), episodic = series.has(film.category ?? '');
  if (rules.format === 'feature' && !feature) reasons.push('Нужен полнометражный фильм');
  if (rules.format === 'series' && !episodic) reasons.push('Нужен сериал');
  if (rules.maxMinutes > 0) {
    if (!feature && !episodic) reasons.push('Неизвестный формат — общее время рассчитать нельзя');
    else if (typeof film.duration !== 'number' || !Number.isFinite(film.duration) || film.duration <= 0) reasons.push('Не указана достоверная длительность');
    else if (episodic && (!Number.isInteger(film.episodes) || (film.episodes ?? 0) <= 0)) reasons.push('Неизвестно число серий — общее время рассчитать нельзя');
    else {
      const minutes = film.duration * (episodic ? film.episodes! : 1);
      if (!Number.isFinite(minutes) || minutes > rules.maxMinutes) reasons.push(`Дольше лимита ${rules.maxMinutes} мин${episodic ? ' за весь сериал' : ''}`);
    }
  }
  const tokens = (film.genre ?? '').split(',').map(normalize).filter(Boolean);
  const unknown = !tokens.length || tokens.some(token => ['неизвестно', 'unknown', 'не указан', '—', '-', '?'].includes(token));
  if (rules.wantedGenres.length && !rules.wantedGenres.some(genre => tokens.includes(normalize(genre)))) reasons.push('Нет ни одного желательного жанра');
  const excluded = rules.excludedGenres.filter(genre => tokens.includes(normalize(genre)));
  if (excluded.length) reasons.push(`Исключённый жанр: ${excluded.join(', ')}`);
  else if (rules.excludedGenres.length && unknown) reasons.push('Жанры не указаны полностью — исключения проверить нельзя');
  return reasons;
}
