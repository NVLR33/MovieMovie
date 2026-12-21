import {
  popcornAccrual,
  type PopcornEconomy,
  type PopcornEntry,
} from "./popcorn-economy";

// All prices/rewards are server-owned. Popcorn is a game currency, never money or user XP.
export const PET_LEVEL_XP = [
  0, 30, 80, 160, 280, 440, 650, 950, 1350, 1900, 2600, 3500,
] as const;
// A new visual form at each existing level; earned XP and the level-12 finale do not move.
export const PET_STAGE_LEVELS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
] as const;
export const PET_STAGE_NAMES = [
  "Зёрнышко",
  "Искорка",
  "Первый хлопок",
  "Пушистик",
  "Попкорныш",
  "Искатель историй",
  "Киноспутник",
  "Хранитель плёнки",
  "Звезда сеанса",
  "Создатель миров",
  "Мастер экрана",
  "Легенда экрана",
] as const;
export const PET_FORM_DETAILS = [
  "Тёплое зёрнышко с любопытным взглядом.",
  "Скорлупа раскрывается, появляется первый хохолок.",
  "Первый пушистый силуэт и маленькие лапки.",
  "Пышные завитки и выразительные брови.",
  "Личный попкорн-стаканчик и ручки.",
  "Башмачки и значок исследователя.",
  "Мягкая накидка для больших приключений.",
  "Сумка с киноплёнкой: истории всегда рядом.",
  "Звёздный ореол первой премьеры.",
  "Начинают проявляться черты выбранной ветки.",
  "Режиссёрская эмблема или пушистый хвост и грива.",
  "Режиссёрское кресло и хлопушка — или добрый киномонстр.",
] as const;
export type PetBranch = "director" | "monster";
export const PET_ACTIVITY = {
  watch: {
    label: "Первый просмотр материала",
    popcorn: 10,
    xp: 6,
    dailyLimit: 5,
  },
  rate: { label: "Первая оценка материала", popcorn: 2, xp: 2, dailyLimit: 10 },
  review: {
    label: "Отдельный отзыв от 80 символов",
    popcorn: 5,
    xp: 8,
    dailyLimit: 3,
  },
  catalog: {
    label: "Принятое предложение в каталог",
    popcorn: 20,
    xp: 15,
    dailyLimit: 1,
  },
} as const;
export type PetActivity = keyof typeof PET_ACTIVITY;
export const PET_CARE = {
  feed: {
    label: "Угостить",
    description: "Попкорн и тёплый сеанс",
    cost: 8,
    xp: 10,
    level: 1,
  },
  play: {
    label: "Поиграть",
    description: "Репетиция кино-приключения",
    cost: 12,
    xp: 16,
    level: 1,
  },
  train: {
    label: "Обучить",
    description: "Мастер-класс по кинематографу",
    cost: 20,
    xp: 30,
    level: 3,
  },
} as const;
export type PetCare = keyof typeof PET_CARE;
export const PET_UPGRADES = {
  projector: {
    label: "Проектор",
    description: "+1 попкорн в час за уровень",
    prices: [60, 120, 240, 400, 650],
  },
  archive: {
    label: "Киноархив",
    description: "+10% опыта питомца от заботы за уровень",
    prices: [80, 180, 350],
  },
  lighting: {
    label: "Световая мастерская",
    description: "Новые софиты и лучи вокруг питомца · только оформление",
    prices: [140, 320, 650, 1100],
  },
  sound: {
    label: "Звуковая студия",
    description: "Колонки, винил и музыкальные детали · без автозвука",
    prices: [160, 360, 720, 1200],
  },
  decor: {
    label: "Мастерская декораций",
    description: "Ковёр, растения, реквизит и премиальная сцена",
    prices: [180, 400, 800, 1400],
  },
} as const;
export type PetUpgrade = keyof typeof PET_UPGRADES;
export const PET_FLAVORS = [
  {
    id: "caramel",
    label: "Карамельный",
    note: "Янтарная глазурь, тягучие ленты и конфетный медальон",
    light: "#fff0bc",
    mid: "#dc9743",
    dark: "#954d22",
    accent: "#efa748",
  },
  {
    id: "salt",
    label: "Морская соль",
    note: "Сливочные завитки, кристаллы соли и морская брошь",
    light: "#fffef1",
    mid: "#f2dfb7",
    dark: "#b79d79",
    accent: "#85dbe8",
  },
  {
    id: "cheese",
    label: "Сырный",
    note: "Золотая сырная пудра, сырный плащ и треугольная эмблема",
    light: "#fff4a2",
    mid: "#f9bf39",
    dark: "#d57923",
    accent: "#ffc04e",
  },
  {
    id: "chocolate",
    label: "Шоколадный",
    note: "Шоколадная шапочка, вафельные детали и какао-брошь",
    light: "#eabf93",
    mid: "#ac704c",
    dark: "#623a30",
    accent: "#e7b58a",
  },
  {
    id: "berry",
    label: "Ягодный",
    note: "Малиновая глазурь, ягодные бусины и листочки",
    light: "#ffe2ec",
    mid: "#e58cac",
    dark: "#a14c76",
    accent: "#e99ac0",
  },
  {
    id: "rainbow",
    label: "Радужный",
    note: "Разноцветные зёрна, праздничная посыпка и звёздный значок",
    light: "#fff0ca",
    mid: "#e9b5e9",
    dark: "#9d83cf",
    accent: "#a5e8ce",
  },
] as const;
export type PetFlavor = (typeof PET_FLAVORS)[number]["id"];
export type PetRoom = { lighting: number; sound: number; decor: number };
/** Shared integer prices. No price/XP supplied by a browser is authoritative. */
export function petCarePolicy(
  kind: PetCare,
  experience: number,
  archiveLevel = 0,
) {
  const base = PET_CARE[kind],
    level = petProgress(experience).level;
  return {
    ...base,
    cost: Math.ceil((base.cost * (10 + 4 * (level - 1))) / 10),
    xp: Math.floor(
      ((base.xp * (100 + 6 * (level - 1))) / 100) *
        (1 + Math.max(0, Math.min(3, archiveLevel)) / 10),
    ),
  };
}
export function petUpgradeLevel(
  pet: { projectorLevel: number; archiveLevel: number; owned?: string[] },
  kind: PetUpgrade,
) {
  if (kind === "projector") return pet.projectorLevel;
  if (kind === "archive") return pet.archiveLevel;
  let level = 0;
  while (
    level < PET_UPGRADES[kind].prices.length &&
    pet.owned?.includes(`room:${kind}:${level + 1}`)
  )
    level++;
  return level;
}
export function petUpgradePrice(
  kind: PetUpgrade,
  tier: number,
  experience = 0,
) {
  const price = PET_UPGRADES[kind].prices[tier];
  return price === undefined
    ? undefined
    : Math.ceil(
        (price * (100 + 8 * (petProgress(experience).level - 1))) / 100,
      );
}
export function petFlavor(owned: string[]): PetFlavor | null {
  return (
    PET_FLAVORS.find((flavor) => owned.includes(`flavor:${flavor.id}`))?.id ??
    null
  );
}
export const PET_ITEMS = [
  { id: "theme:neon", label: "Неоновый кинозал", price: 120 },
  { id: "theme:retro", label: "Старый кинотеатр", price: 180 },
  { id: "theme:cosmic", label: "Космическая премьера", price: 300 },
  { id: "accessory:bowtie", label: "Бабочка", price: 40 },
  { id: "accessory:glasses", label: "3D-очки", price: 60 },
  { id: "accessory:cap", label: "Режиссёрский берет", price: 180 },
  { id: "accessory:crown", label: "Корона кинозвезды", price: 250 },
  { id: "accessory:scarf", label: "Шарф киномана", price: 45 },
  { id: "accessory:headphones", label: "Наушники композитора", price: 90 },
  { id: "accessory:flower", label: "Цветок за ушком", price: 55 },
  { id: "accessory:wizard", label: "Шляпа фантазёра", price: 140 },
  { id: "accessory:detective", label: "Шляпа детектива", price: 160 },
  { id: "accessory:astronaut", label: "Шлем космонавта", price: 220 },
  { id: "theme:velvet", label: "Бархатная премьера", price: 160 },
  { id: "theme:garden", label: "Летний кинотеатр", price: 200 },
  { id: "theme:noir", label: "Чёрно-белый сеанс", price: 240 },
] as const;
export const PET_QUESTS = [
  { id: "watch", label: "Открой новую историю", target: 1, popcorn: 6, xp: 12 },
  { id: "rate", label: "Две первые оценки", target: 2, popcorn: 8, xp: 18 },
  {
    id: "review",
    label: "Напиши содержательный отзыв",
    target: 1,
    popcorn: 12,
    xp: 25,
  },
] as const;

export function petProgress(experience: number) {
  const xp = Number.isFinite(experience)
    ? Math.max(0, Math.floor(experience))
    : 0;
  const level = Math.max(
    1,
    PET_LEVEL_XP.filter((target) => xp >= target).length,
  );
  const stage = Math.max(
    0,
    PET_STAGE_LEVELS.filter((target) => level >= target).length - 1,
  );
  const next = PET_LEVEL_XP[level] ?? null;
  const base = PET_LEVEL_XP[level - 1];
  return {
    level,
    stage,
    next,
    percentage:
      next === null ? 100 : Math.min(100, ((xp - base) / (next - base)) * 100),
  };
}
export function petStageName(experience: number, branch: PetBranch) {
  const { stage } = petProgress(experience);
  return stage === PET_STAGE_LEVELS.length - 1
    ? branch === "director"
      ? "Режиссёр легенд"
      : "Кино-монстр"
    : PET_STAGE_NAMES[stage];
}
export function petProduction(
  lastCollectedAt: Date | string | null,
  projectorLevel: number,
  now = new Date(),
) {
  const { rate, pending, capacity } = popcornAccrual(
    lastCollectedAt,
    projectorLevel,
    now,
  );
  return { rate, pending, capacity };
}
export function petDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
export function parseOwnedItems(raw: string): string[] {
  try {
    const items: unknown = JSON.parse(raw);
    return Array.isArray(items)
      ? [
          ...new Set(
            items.filter(
              (id): id is string =>
                typeof id === "string" &&
                (PET_ITEMS.some((item) => item.id === id) ||
                  PET_FLAVORS.some((flavor) => id === `flavor:${flavor.id}`) ||
                  ["lighting", "sound", "decor"].some((kind) =>
                    [1, 2, 3, 4].some(
                      (level) => id === `room:${kind}:${level}`,
                    ),
                  )),
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}
export type PetPublic = {
  flavor?: PetFlavor | null;
  room?: PetRoom;
  name: string;
  experience: number;
  branch: PetBranch;
  theme: string;
  accessory: string;
  level: number;
  stage: number;
};
export type PetSnapshot = PetPublic & {
  adopted: boolean;
  balance: number;
  projectorLevel: number;
  archiveLevel: number;
  owned: string[];
  showInProfile: boolean;
  productionCarry: number;
  economy: PopcornEconomy;
  lastCollectedAt: string | null;
  serverNow: string;
  pending: number;
  dailyCounts: Record<PetActivity, number>;
  cared: string[];
  claimed: string[];
  ledger: PopcornEntry[];
};
