export const RATING_CRITERIA = [
  { id: 'story', label: 'Сюжет', hint: 'История, её развитие и цельность' },
  { id: 'visuals', label: 'Визуал', hint: 'Кадр, постановка и художественное решение' },
  { id: 'sound', label: 'Звук и музыка', hint: 'Музыка, звуковое оформление и их работа в истории' },
  { id: 'acting', label: 'Актёрская игра', hint: 'Убедительность персонажей и исполнения' },
  { id: 'atmosphere', label: 'Атмосфера', hint: 'Насколько цельным и убедительным ощущается мир истории' },
] as const;
export type Criterion = (typeof RATING_CRITERIA)[number]['id'];
export type CriteriaScores = Record<Criterion, number>;
export const VIEWING_EMOTIONS = [
  { id: 'joy', label: 'Порадовал', icon: '😊' },
  { id: 'moved', label: 'Растрогал', icon: '🥹' },
  { id: 'anxious', label: 'Встревожил', icon: '😟' },
  { id: 'surprised', label: 'Удивил', icon: '😮' },
  { id: 'inspired', label: 'Вдохновил', icon: '✨' },
  { id: 'calm', label: 'Успокоил', icon: '😌' },
  { id: 'scared', label: 'Напугал', icon: '😨' },
  { id: 'indifferent', label: 'Оставил равнодушным', icon: '😐' },
] as const;
export type ViewingEmotion = (typeof VIEWING_EMOTIONS)[number]['id'];
export function parseCriteria(value: unknown): CriteriaScores {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Заполни все пять критериев');
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 5 || Object.keys(input).some(k => !RATING_CRITERIA.some(c => c.id === k))) throw Error('Нужны ровно пять критериев');
  const result = {} as CriteriaScores;
  for (const { id } of RATING_CRITERIA) {
    const n = input[id];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 1 || n > 10 || !Number.isInteger(n * 2)) throw Error('Каждый критерий: от 1 до 10 с шагом 0.5');
    result[id] = n;
  }
  return result;
}
export function criteriaAverage(value: CriteriaScores): number {
  const scores = parseCriteria(value);
  return Math.round(RATING_CRITERIA.reduce((s, c) => s + scores[c.id], 0) / 5 * 10) / 10;
}
export function parseEmotions(value: unknown): ViewingEmotion[] {
  if (!Array.isArray(value) || value.length > 3 || new Set(value).size !== value.length || value.some(id => !VIEWING_EMOTIONS.some(e => e.id === id))) throw Error('Выбери до трёх разных впечатлений');
  return value as ViewingEmotion[];
}
/** Upper-bound integer bins: (8,9] -> 9, (9,10] -> 10; includes historical 0.5. */
export function ratingBinCount(dist: Record<string, number>, score: number) {
  return Object.entries(dist).reduce((sum, [key, count]) => sum + (Math.ceil(Number(key)) === score ? Number(count) : 0), 0);
}
export function actingLabel(category: string) {
  return /аниме|мульт/iu.test(category) ? 'Персонажи и озвучка' : 'Актёрская игра';
}
export type ImpressionSnapshot = {
  mine: CriteriaScores | null;
  emotions: ViewingEmotion[];
  averages: Record<Criterion, number | null>;
  detailedCount: number;
  emotionCount: number;
  emotionVotes: Partial<Record<ViewingEmotion, number>>;
};
