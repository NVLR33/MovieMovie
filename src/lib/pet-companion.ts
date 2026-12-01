export const PET_INTERACTIONS = [
  {
    id: 'love',
    label: 'Погладить',
    reply: 'Мур-поп! С тобой даже титры уютнее.',
    duration: 2200,
    icon: 'heart',
  },
  {
    id: 'wave',
    label: 'Дай пять',
    reply: 'Есть контакт! Мы отличная съёмочная группа.',
    duration: 1800,
    icon: 'hand',
  },
  {
    id: 'hop',
    label: 'Подпрыгни',
    reply: 'Дубль один — полёт нормальный!',
    duration: 1800,
    icon: 'sparkles',
  },
  {
    id: 'dance',
    label: 'Потанцуем',
    reply: 'Саундтрек у нас в голове. Лови ритм!',
    duration: 2800,
    icon: 'music',
  },
  {
    id: 'peek',
    label: 'Ку-ку',
    reply: 'За кадром… в кадре! Вот и я.',
    duration: 2000,
    icon: 'eye',
  },
  {
    id: 'doze',
    label: 'Отдохнуть',
    reply: 'Маленький антракт. Разбуди меня любым действием.',
    duration: 4000,
    icon: 'moon',
  },
] as const;
export type PetInteraction =
  | (typeof PET_INTERACTIONS)[number]['id']
  | 'snack'
  | 'catch'
  | 'celebrate'
  | 'pose'
  | 'idle';
export function petReaction(kind: PetInteraction) {
  return (
    PET_INTERACTIONS.find((item) => item.id === kind) ||
    (
      {
        snack: {
          reply: 'Хрум! Спасибо за угощение. Забота сохранена.',
          duration: 2400,
        },
        catch: {
          reply: 'Билет пойман! Ещё одна маленькая премьера.',
          duration: 1600,
        },
        celebrate: { reply: 'Ура! Снимаем счастливый дубль.', duration: 2600 },
        pose: {
          reply: 'Как тебе мой новый образ? Я готов к крупному плану!',
          duration: 2400,
        },
        idle: {
          reply: 'Я здесь. Погладь меня или позови поиграть.',
          duration: 0,
        },
      } as const
    )[kind as 'snack' | 'catch' | 'celebrate' | 'pose' | 'idle']
  );
}
export const PET_TICKET_SPOTS = [
  { x: 18, y: 23 },
  { x: 76, y: 29 },
  { x: 24, y: 65 },
  { x: 73, y: 64 },
  { x: 49, y: 17 },
] as const;
export function petTicketProgress(caught: number) {
  const count = Number.isFinite(caught)
    ? Math.max(0, Math.min(PET_TICKET_SPOTS.length, Math.floor(caught)))
    : 0;
  return {
    count,
    total: PET_TICKET_SPOTS.length,
    done: count === PET_TICKET_SPOTS.length,
    spot: PET_TICKET_SPOTS[Math.min(count, PET_TICKET_SPOTS.length - 1)],
  };
}
/** Server acknowledgements may cue a reaction, never manufacture rewards locally. */
export function petMutationReaction(
  body: Record<string, unknown>,
): PetInteraction | null {
  if (body.action === 'care')
    return body.kind === 'feed'
      ? 'snack'
      : body.kind === 'play'
        ? 'hop'
        : 'celebrate';
  if (
    body.action === 'buy' ||
    body.action === 'equip' ||
    body.action === 'customize'
  )
    return 'pose';
  if (
    ['adopt', 'collect', 'quest', 'milestone', 'weekly', 'upgrade'].includes(
      String(body.action),
    )
  )
    return 'celebrate';
  return null;
}
