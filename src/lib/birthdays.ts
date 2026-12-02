export const BIRTHDAY_GIFT = 100;
export const BIRTHDAY_MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
export type BirthdayVisibility = 'hidden' | 'friends' | 'all';
export type BirthdayDate = { day: number; month: number };
export type BirthdayFilm = { id: number; title: string; poster: string };
export type BirthdaySnapshot = {
  settings: {
    day: number | null;
    month: number | null;
    visibility: BirthdayVisibility;
    calendar: boolean;
    timezone: string;
    festive: boolean;
    changeAfter: string | null;
  };
  today: boolean;
  year: number;
  seen: boolean;
  claimed: boolean;
  awards: number[];
  gift: number;
  favorites: BirthdayFilm[];
};
export function validBirthday(day: unknown, month: unknown): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month)) return false;
  const d = new Date(Date.UTC(2000, Number(month) - 1, Number(day)));
  return d.getUTCDate() === day && d.getUTCMonth() + 1 === month;
}
export function birthdayTimezone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 80)
    throw new Error('Выбери корректный часовой пояс');
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions()
      .timeZone;
  } catch {
    throw new Error('Выбери корректный часовой пояс');
  }
}
export function birthdayClock(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}
export function birthdayInYear(day: number, month: number, year: number) {
  return new Date(
    Date.UTC(
      year,
      month - 1,
      month === 2 &&
        day === 29 &&
        new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1
        ? 28
        : day,
    ),
  );
}
export function birthdayDistance(
  date: BirthdayDate,
  now: Date,
  timezone = 'UTC',
) {
  const clock = birthdayClock(now, timezone),
    today = Date.UTC(clock.year, clock.month - 1, clock.day);
  let next = birthdayInYear(date.day, date.month, clock.year);
  if (next.getTime() < today)
    next = birthdayInYear(date.day, date.month, clock.year + 1);
  return Math.round((next.getTime() - today) / 86400000);
}
export function birthdayVisible(
  visibility: string,
  isFriend: boolean,
  isOwner = false,
) {
  return (
    isOwner || visibility === 'all' || (visibility === 'friends' && isFriend)
  );
}
const JOKES = [
  'Сегодня ты — главный герой. Можно не развивать сюжет: просто ешь торт. Критики подождут.',
  'С днём рождения! Пусть деньги приходят чаще, чем вопрос «Что будем смотреть?». И выбираются быстрее.',
  'Ещё один сезон тебя продлили! Бюджет на счастье увеличен, токсичных персонажей вырезали на монтаже.',
  'Сегодня можно пересматривать любимое без чувства вины. Впрочем, вчера тоже было можно. Но сегодня ещё и торт.',
];
export function birthdayGreeting(userId: number, year: number) {
  return JOKES[Math.abs(userId + year) % JOKES.length];
}
