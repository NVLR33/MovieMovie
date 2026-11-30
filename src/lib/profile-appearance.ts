export type AppearanceKey =
  | 'headerStyle'
  | 'avatarFrame'
  | 'headerFrame'
  | 'profileEffect'
  | 'nameEffect'
  | 'nameColor';
export type AppearanceOption = {
  id: string;
  label: string;
  xp: number;
  description: string;
};
const option = (
  id: string,
  label: string,
  xp: number,
  description: string,
): AppearanceOption => ({ id, label, xp, description });
export const PROFILE_FRAMES = [
  option('none', 'Без рамки', 0, 'Чистый силуэт'),
  option('gold', 'Золото', 500, 'Тёплый металлический кант'),
  option('neon', 'Неон', 1500, 'Мятный световой контур'),
  option('violet', 'Аметист', 2500, 'Глубокий фиолетовый кристалл'),
  option('sakura', 'Сакура', 800, 'Нежный розовый фарфор'),
  option('fire', 'Огонь', 1200, 'Медный кант и тёплый свет'),
  option('ice', 'Лёд', 1800, 'Холодные голубые грани'),
  option('rainbow', 'Радуга', 3000, 'Спектральный перелив'),
  option('cyberpunk', 'Киберпанк', 2000, 'Двойной контур: циан и фуксия'),
  option('blood', 'Рубин', 1600, 'Глубокий винный металл'),
  option('emerald', 'Изумруд', 900, 'Зелёный драгоценный камень'),
  option('sunset', 'Закат', 1100, 'Янтарный час'),
  option('diamond', 'Алмаз', 3500, 'Платиновый свет'),
  option('galaxy', 'Галактика', 2800, 'Космический двухцветный ореол'),
  option('glitch', 'Глитч', 2200, 'Графичный цифровой сдвиг'),
  option('anime', 'Аниме', 1400, 'Розовый контур с акцентом'),
];
export const PROFILE_APPEARANCE: Record<
  AppearanceKey,
  { label: string; options: AppearanceOption[] }
> = {
  headerStyle: {
    label: 'Обложка',
    options: [
      option('1', 'После титров', 0, 'Чернильный фиолетовый и мягкий свет'),
      option('2', 'Тёплый кадр', 0, 'Терракота, плёнка и вечернее солнце'),
      option('3', 'Глубина', 0, 'Петрольный синий и прохладный горизонт'),
      option('4', 'Премьера', 1000, 'Шампанское и золотой свет'),
      option('5', 'Авторский кадр', 2000, 'Розовый закат или твоё изображение'),
    ],
  },
  avatarFrame: { label: 'Рамка аватара', options: PROFILE_FRAMES },
  headerFrame: { label: 'Рамка обложки', options: PROFILE_FRAMES },
  profileEffect: {
    label: 'Атмосфера',
    options: [
      option('none', 'Тишина', 0, 'Только цвет и композиция'),
      option('particles', 'Пыль проектора', 600, 'Светящиеся частицы в луче'),
      option('rain', 'Ночной дождь', 800, 'Тонкие диагональные дорожки'),
      option('fireflies', 'Светлячки', 1000, 'Медленно дышащие огоньки'),
      option('snow', 'Первый снег', 700, 'Мягкая снежная глубина'),
      option('stars', 'Созвездие', 900, 'Точки и линии личной вселенной'),
      option('aurora', 'Северное сияние', 1500, 'Шёлковые ленты света'),
      option(
        'matrix',
        'Цифровой след',
        2000,
        'Редкая сетка и движущийся сканер',
      ),
      option(
        'cinema',
        'Киноплёнка',
        1200,
        'Перфорация и фактура аналогового кадра',
      ),
      option(
        'spotlight',
        'Прожектор',
        1400,
        'Свет премьеры; в превью следует за курсором',
      ),
    ],
  },
  nameEffect: {
    label: 'Характер имени',
    options: [
      option('none', 'Оригинал', 0, 'Спокойная типографика'),
      option(
        'glow',
        'Послесвечение',
        300,
        'Мягкий ореол без потери читаемости',
      ),
      option('typewriter', 'Титры', 400, 'Тонкий курсор, имя всегда видно'),
      option('gradient', 'Шёлк', 500, 'Медленный световой перелив'),
      option('shake', 'Импульс', 600, 'Редкий деликатный акцент'),
      option('rainbow', 'Спектр', 1000, 'Цветная полоса света'),
      option(
        'neon-flicker',
        'Неоновая вывеска',
        800,
        'Плавное дыхание, без мигания',
      ),
      option('fire-text', 'Тлеющий свет', 1200, 'Медно-золотой градиент'),
      option('ice-text', 'Иней', 1100, 'Серебристо-голубая типографика'),
      option(
        'glitch-text',
        'Двойная экспозиция',
        1500,
        'Цветные тени без быстрой тряски',
      ),
    ],
  },
  nameColor: {
    label: 'Палитра имени',
    options: [
      option('default', 'Оригинальный', 0, 'Белый на тёмной обложке'),
      option('gold', 'Золотой', 200, 'Тёплый свет'),
      option('rose', 'Розовый', 200, 'Пудровый акцент'),
      option('cyan', 'Циан', 300, 'Холодный акцент'),
      option('lime', 'Лайм', 300, 'Живой зелёный'),
      option('orange', 'Мандарин', 400, 'Тёплый оранжевый'),
      option('purple-pink', 'Сиреневый шёлк', 600, 'От фиолетового к розовому'),
      option('fire-gradient', 'Пламя', 800, 'Янтарь и медь'),
      option('ocean-gradient', 'Океан', 900, 'Синий и бирюза'),
      option('aurora-gradient', 'Аврора', 1200, 'Северный спектр'),
    ],
  },
};
export type ProfileAppearance = {
  username: string;
  bio: string;
  headerStyle: number;
  headerImage: string;
  avatarFrame: string;
  headerFrame: string;
  profileEffect: string;
  nameEffect: string;
  nameColor: string;
};
export function profileAppearance(user: {
  username: string;
  bio?: string | null;
  headerStyle?: number | null;
  headerImage?: string | null;
  avatarFrame?: string | null;
  headerFrame?: string | null;
  profileEffect?: string | null;
  nameEffect?: string | null;
  nameColor?: string | null;
}): ProfileAppearance {
  return {
    username: user.username,
    bio: user.bio ?? '',
    headerStyle: user.headerStyle ?? 1,
    headerImage: user.headerImage ?? '',
    avatarFrame: user.avatarFrame ?? 'none',
    headerFrame: user.headerFrame ?? 'none',
    profileEffect: user.profileEffect ?? 'none',
    nameEffect: user.nameEffect ?? 'none',
    nameColor: user.nameColor ?? 'default',
  };
}
export function appearancePatch(
  saved: ProfileAppearance,
  draft: ProfileAppearance,
): Partial<ProfileAppearance> {
  return Object.fromEntries(
    (Object.keys(saved) as (keyof ProfileAppearance)[])
      .filter((key) => saved[key] !== draft[key])
      .map((key) => [key, draft[key]]),
  );
}
export function appearanceOption(
  key: AppearanceKey,
  value: string | number,
): AppearanceOption | undefined {
  return PROFILE_APPEARANCE[key].options.find(
    (item) => item.id === String(value),
  );
}
export function lockedAppearance(
  saved: ProfileAppearance,
  draft: ProfileAppearance,
  xp: number,
): AppearanceKey[] {
  return (Object.keys(PROFILE_APPEARANCE) as AppearanceKey[]).filter(
    (key) =>
      draft[key] !== saved[key] &&
      (appearanceOption(key, draft[key])?.xp ?? Infinity) > xp,
  );
}
export const APPEARANCE_PRESETS: {
  id: string;
  label: string;
  description: string;
  look: Partial<ProfileAppearance>;
}[] = [
  {
    id: 'quiet',
    label: 'Тихий сеанс',
    description: 'Чистая типографика и глубокий фиолетовый',
    look: {
      headerStyle: 1,
      avatarFrame: 'none',
      headerFrame: 'none',
      profileEffect: 'none',
      nameEffect: 'none',
      nameColor: 'default',
    },
  },
  {
    id: 'warm',
    label: 'Аналоговый вечер',
    description: 'Терракота, плёнка и золотые титры',
    look: {
      headerStyle: 2,
      avatarFrame: 'gold',
      headerFrame: 'sunset',
      profileEffect: 'cinema',
      nameEffect: 'glow',
      nameColor: 'gold',
    },
  },
  {
    id: 'polar',
    label: 'Полярная ночь',
    description: 'Петрольный синий, сияние и серебро',
    look: {
      headerStyle: 3,
      avatarFrame: 'ice',
      headerFrame: 'ice',
      profileEffect: 'aurora',
      nameEffect: 'ice-text',
      nameColor: 'cyan',
    },
  },
];
