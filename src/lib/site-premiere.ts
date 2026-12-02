import { birthdayClock } from './birthdays';

export const PREMIERE_TIMEZONE = 'Europe/Moscow';
export const PREMIERE_GIFT = 100;
export const PREMIERE_GREETING =
  'Сайт стал старше, а мы всё ещё полчаса выбираем фильм. Стабильность — признак мастерства.';
export type PremiereEntry = {
  id: number;
  year: number;
  message: string;
  userId: number;
  username: string;
  movieId: number;
  title: string;
  poster: string;
};
export type PremiereSnapshot = {
  active: boolean;
  year: number;
  serverNow: string;
  nextAt: string;
  signedIn: boolean;
  seen: boolean;
  festive: boolean;
  claimed: boolean;
  gift: number;
  awards: number[];
  years: number[];
};
export function premiereClock(now = new Date()) {
  const clock = birthdayClock(now, PREMIERE_TIMEZONE);
  const active = clock.month === 9 && clock.day === 30;
  const nextYear =
    clock.month > 9 || (clock.month === 9 && clock.day > 30)
      ? clock.year + 1
      : clock.year;
  return {
    year: clock.year,
    active,
    nextAt: `${nextYear}-09-29T21:00:00.000Z`,
  };
}
export function premiereYear(value: unknown, now = new Date()) {
  const year =
    typeof value === 'string' && /^\d{4}$/.test(value) ? Number(value) : value;
  if (
    !Number.isInteger(year) ||
    Number(year) < 2000 ||
    Number(year) > premiereClock(now).year
  )
    throw new Error('Выбери доступный год капсулы');
  return Number(year);
}
export function premiereMessage(value: unknown) {
  if (typeof value !== 'string')
    throw new Error('Добавь короткую записку о фильме');
  const message = value.trim();
  if (
    message.length < 10 ||
    message.length > 280 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)
  )
    throw new Error('Записка — от 10 до 280 символов');
  return message;
}
