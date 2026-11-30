export const JOURNEY_STEPS = [
  {
    id: 'discover',
    title: 'Найти своё',
    caption: 'Не больше контента. Больше попаданий в настроение.',
  },
  {
    id: 'remember',
    title: 'Оставить след',
    caption: 'Собрать истории в личный кинодневник.',
  },
  {
    id: 'grow',
    title: 'Увидеть прогресс',
    caption: 'Маленькие действия складываются в твой маршрут.',
  },
  {
    id: 'together',
    title: 'Найти своих',
    caption: 'Разделить впечатления, а не соревноваться вкусами.',
  },
] as const;
export const JOURNEY_KEY = 'mg_welcome_journey_v1';
export type JourneyState = {
  hints: boolean;
  visited: number[];
  dismissed: string[];
};
export const EMPTY_JOURNEY: JourneyState = {
  hints: false,
  visited: [],
  dismissed: [],
};
export function parseJourney(raw: string | null): JourneyState {
  try {
    const value = JSON.parse(raw || 'null');
    if (!value || typeof value !== 'object') return EMPTY_JOURNEY;
    return {
      hints: value.hints === true,
      visited: Array.isArray(value.visited)
        ? [
            ...new Set<number>(
              value.visited.filter(
                (n: unknown) =>
                  typeof n === 'number' &&
                  Number.isInteger(n) &&
                  n >= 0 &&
                  n < JOURNEY_STEPS.length,
              ),
            ),
          ].sort()
        : [],
      dismissed: Array.isArray(value.dismissed)
        ? [
            ...new Set<string>(
              value.dismissed.filter(
                (id: unknown) =>
                  typeof id === 'string' && Object.hasOwn(PAGE_HINTS, id),
              ),
            ),
          ]
        : [],
    };
  } catch {
    return EMPTY_JOURNEY;
  }
}
export const PAGE_HINTS: Record<
  string,
  { title: string; text: string; href: string; label: string }
> = {
  catalog: {
    title: 'Сначала настроение, потом фильтры.',
    text: 'Открой карточку для быстрого знакомства. Список «Посмотреть» поможет не потерять находку; для сохранения нужен вход.',
    href: '/discover',
    label: 'Другие способы найти кино',
  },
  movie: {
    title: 'Просмотр — твоё решение.',
    text: 'Открытие карточки ничего не отмечает. Добавляй в дневник только то, что действительно посмотрел, и ставь собственную оценку.',
    href: '/profile',
    label: 'Открыть кинодневник',
  },
  profile: {
    title: 'Твой профиль растёт вместе с тобой.',
    text: 'Просмотры и оценки становятся статистикой, открытиями на глобусе и достижениями. Оформление и плитки можно настроить под себя.',
    href: '/achievements',
    label: 'Посмотреть достижения',
  },
  world: {
    title: 'Каждая страна — новая точка входа.',
    text: 'Выбирай страны на карте и знакомься с их кино. Личная география строится по отмеченным просмотрам.',
    href: '/catalog',
    label: 'Вернуться к историям',
  },
  games: {
    title: 'Играй из любопытства.',
    text: 'Мини-игры — ещё один способ встретиться со знакомым кино. Не нужно играть каждый день или гнаться за результатом.',
    href: '/challenges',
    label: 'Другие небольшие цели',
  },
  achievements: {
    title: 'Достижения — след твоих открытий.',
    text: 'У каждого свой темп. Условия награды видны в её карточке; знакомство с сайтом само по себе не выдаёт опыт.',
    href: '/profile',
    label: 'Мой прогресс',
  },
  friends: {
    title: 'Начните с общей истории.',
    text: 'В профиле другого зрителя можно увидеть общие фильмы. Переписка и заявки доступны после входа.',
    href: '/leaderboard',
    label: 'Зрители в цифрах',
  },
  watchlist: {
    title: 'Планы, а не обязательства.',
    text: 'Здесь живут отложенные истории. Список можно менять в любой момент — смотреть всё по порядку не обязательно.',
    href: '/catalog',
    label: 'Найти следующую историю',
  },
};
export function journeyHint(page: string) {
  return Object.hasOwn(PAGE_HINTS, page) ? PAGE_HINTS[page] : null;
}
export function showGuestWelcome(
  page: string,
  signedIn: boolean,
  loading: boolean,
  initialSignedIn?: boolean,
) {
  return (
    page === 'welcome' ||
    (page === 'home' && !signedIn && (!loading || initialSignedIn === false))
  );
}
