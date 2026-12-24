export const COLLECTIBLE_RARITIES = {
  common: { label: "Обычная", material: "Матовая печать", color: "#c8b99d" },
  rare: { label: "Редкая", material: "Хром", color: "#79daef" },
  epic: {
    label: "Эпическая",
    material: "Призматическая фольга",
    color: "#bc9cff",
  },
  legendary: {
    label: "Легендарная",
    material: "Золотое тиснение",
    color: "#f6ce77",
  },
} as const;
export type CollectibleRarity = keyof typeof COLLECTIBLE_RARITIES;
// Original artifacts, not licensed character art. These introductory rewards use diary
// marks, never pretend to confirm Rutube playback or an uncurated film scene.
export const CINEMA_COLLECTIBLES = [
  {
    id: "first-ticket",
    artwork: "/images/collectibles/first-ticket-card-low-poly.webp",
    number: "001",
    name: "Место в первом ряду",
    rarity: "common",
    set: "Следы кино",
    kind: "Билет",
    caption: "Большое путешествие начинается с одного билета.",
    story:
      "Шероховатая бумага, тёплый свет проектора и несколько минут до начала. Сохрани ощущение первой истории в своём кинодневнике.",
    requirement: "Отметить просмотренным хотя бы один материал.",
    target: 1,
    rule: "all",
  },
  {
    id: "neon-pursuit",
    artwork: "/images/collectibles/neon-pursuit-card-low-poly.webp",
    number: "002",
    name: "Неоновый след",
    rarity: "rare",
    set: "Следы кино",
    kind: "Миниатюра",
    caption: "Город уснул. История — ещё нет.",
    story:
      "Дождь на стекле, красные огни и поворот в неизвестность. Авторская автомобильная миниатюра для тех, кто любит истории с напряжением.",
    requirement: "Отметить просмотренными три разных триллера.",
    target: 3,
    rule: "thriller",
  },
  {
    id: "orbital-relic",
    artwork: "/images/collectibles/orbital-relic-card-low-poly.webp",
    number: "003",
    name: "За горизонтом",
    rarity: "epic",
    set: "Следы кино",
    kind: "Артефакт",
    caption: "У каждой орбиты есть неизвестная сторона.",
    story:
      "Навигационный прибор из воображаемой обсерватории. Его кольца хранят маршруты к мирам, до которых можно добраться только через экран.",
    requirement:
      "Отметить просмотренными пять разных материалов в жанре «Фантастика».",
    target: 5,
    rule: "scifi",
  },
  {
    id: "golden-projector",
    artwork: "/images/collectibles/golden-projector-card-low-poly.webp",
    number: "004",
    name: "Хранитель историй",
    rarity: "legendary",
    set: "Следы кино",
    kind: "Скульптура",
    caption: "Не просто смотреть. Открывать разные миры.",
    story:
      "Золотой проектор — символ личной синематеки. Он соединяет разные формы кино в один луч: твой собственный зрительский путь.",
    requirement:
      "Отметить 20 разных материалов минимум из пяти категорий каталога.",
    target: 20,
    rule: "explorer",
  },
  {
    id: "last-take",
    artwork: "/images/collectibles/last-take-card-low-poly.webp",
    number: "005",
    name: "Последний дубль",
    rarity: "common",
    set: "Следы кино",
    kind: "Реквизит",
    caption: "Каждая история начинается с команды «Мотор».",
    story:
      "Хлопушка и банки плёнки из воображаемого павильона. Напоминание о первых историях, которые ты сохранил в дневнике.",
    requirement: "Отметить просмотренными пять разных материалов.",
    target: 5,
    rule: "all",
  },
  {
    id: "midnight-screen",
    artwork: "/images/collectibles/midnight-screen-card-low-poly.webp",
    number: "006",
    name: "После полуночи",
    rarity: "rare",
    set: "Следы кино",
    kind: "Миниатюра",
    caption: "Экран светится. Дом уже спит.",
    story:
      "Ретро-телевизор и кассета для напряжённых ночных историй. Без помех и без случайных выпадений.",
    requirement:
      "Отметить просмотренными три разных материала в жанре «Ужасы».",
    target: 3,
    rule: "horror",
  },
  {
    id: "star-courier",
    artwork: "/images/collectibles/star-courier-card-low-poly.webp",
    number: "007",
    name: "Звёздный курьер",
    rarity: "rare",
    set: "Следы кино",
    kind: "Аппарат",
    caption: "Следующая остановка — неизвестность.",
    story:
      "Маленькая ракета для больших путешествий. Её площадка хранит следы вымышленных экспедиций.",
    requirement:
      "Отметить просмотренными пять разных материалов в жанре «Приключения».",
    target: 5,
    rule: "adventure",
  },
  {
    id: "quiet-harbor",
    artwork: "/images/collectibles/quiet-harbor-card-low-poly.webp",
    number: "008",
    name: "Тихая гавань",
    rarity: "rare",
    set: "Следы кино",
    kind: "Диорама",
    caption: "У каждой бури есть свой берег.",
    story:
      "Маяк на скалистом острове — для историй о людях, выборе и возвращении домой.",
    requirement:
      "Отметить просмотренными пять разных материалов в жанре «Драма».",
    target: 5,
    rule: "drama",
  },
  {
    id: "sky-castle",
    artwork: "/images/collectibles/sky-castle-card-low-poly.webp",
    number: "009",
    name: "Замок за облаками",
    rarity: "epic",
    set: "Следы кино",
    kind: "Артефакт",
    caption: "Чудеса начинаются выше привычного.",
    story:
      "Три башни на парящем утёсе. Авторский замок для миров, в которых невозможное становится обыденным.",
    requirement:
      "Отметить просмотренными пять разных материалов в жанре «Фэнтези».",
    target: 5,
    rule: "fantasy",
  },
  {
    id: "above-credits",
    artwork: "/images/collectibles/above-credits-card-low-poly.webp",
    number: "010",
    name: "Выше титров",
    rarity: "legendary",
    set: "Следы кино",
    kind: "Скульптура",
    caption: "Финальные титры — ещё не конец пути.",
    story:
      "Воздушный шар, корзина и дорожный чемодан. Знак большой и разнообразной личной синематеки.",
    requirement:
      "Отметить 50 разных материалов минимум из пяти категорий каталога.",
    target: 50,
    rule: "explorer",
  },
] as const;
export type CinemaCollectible = (typeof CINEMA_COLLECTIBLES)[number];
export type CollectibleId = CinemaCollectible["id"];
export type CollectibleAward = {
  id: CollectibleId;
  earnedAt: string;
  slot: number | null;
};
export type CollectibleSnapshot = {
  awards: CollectibleAward[];
  progress: Record<
    CollectibleId,
    { current: number; target: number; eligible: boolean }
  >;
};
export type CollectibleWatch = {
  movieId: number;
  genre: string;
  category: string;
};
const genreRules: Partial<Record<CinemaCollectible["rule"], string>> = {
  thriller: "триллер",
  scifi: "фантастика",
  horror: "ужасы",
  adventure: "приключения",
  drama: "драма",
  fantasy: "фэнтези",
};

export function collectibleProgress(
  rows: readonly CollectibleWatch[],
): CollectibleSnapshot["progress"] {
  const unique = [...new Map(rows.map((row) => [row.movieId, row])).values()];
  const categories = new Set(
    unique.map((row) => row.category.trim()).filter(Boolean),
  ).size;
  return Object.fromEntries(
    CINEMA_COLLECTIBLES.map((card) => {
      const genre = genreRules[card.rule];
      const current = genre
        ? unique.filter((row) =>
            row.genre
              .toLocaleLowerCase("ru")
              .split(",")
              .some((token) => token.trim() === genre),
          ).length
        : unique.length;
      return [
        card.id,
        {
          current: Math.min(current, card.target),
          target: card.target,
          eligible:
            current >= card.target &&
            (card.rule !== "explorer" || categories >= 5),
        },
      ];
    }),
  ) as CollectibleSnapshot["progress"];
}
export function validateCollectibleSlots(value: unknown): CollectibleId[] {
  if (
    !Array.isArray(value) ||
    value.length > 3 ||
    value.some(
      (id) =>
        typeof id !== "string" ||
        !CINEMA_COLLECTIBLES.some((card) => card.id === id),
    ) ||
    new Set(value).size !== value.length
  )
    throw new Error("Выбери до трёх разных предметов коллекции");
  return value as CollectibleId[];
}
export function collectibleById(id: string) {
  return CINEMA_COLLECTIBLES.find((card) => card.id === id);
}
