/** Lightweight registry only: importing album metadata must never load Three.js. */
export const COLLECTIBLE_FIGURINES = {
  "golden-projector": {
    key: "projector",
    label: "3D-статуэтка проектора",
    description:
      "Полигональный кинопроектор: гранёные катушки, корпус, линза и подставка.",
    preview: "/images/collectibles/golden-projector-figurine.webp",
  },
  "neon-pursuit": {
    key: "neon-coupe",
    label: "3D-статуэтка неонового купе",
    description:
      "Полигональное купе на мокрой дороге: объёмные колёса, окна, фары, спойлер и неоновые акценты.",
    preview: "/images/collectibles/neon-pursuit-figurine.webp",
  },
  "orbital-relic": {
    key: "orbital-relic",
    label: "3D-статуэтка орбитального артефакта",
    description:
      "Полигональный орбитальный прибор: гранёное ядро, три объёмных кольца со шкалами и шестигранная подставка с компасом.",
    preview: "/images/collectibles/orbital-relic-figurine.webp",
  },
  "first-ticket": {
    key: "front-row",
    label: "3D-статуэтка кресла с билетом",
    description:
      "Полигональное кинокресло: бордовая обивка, подлокотники, подстаканник и объёмный билет 001 на ступени кинозала.",
    preview: "/images/collectibles/first-ticket-figurine.webp",
  },
  "last-take": {
    key: "last-take",
    label: "3D-статуэтка «Последний дубль»",
    description:
      "Авторская полигональная миниатюра «Последний дубль» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/last-take-figurine.webp",
  },
  "midnight-screen": {
    key: "midnight-screen",
    label: "3D-статуэтка «После полуночи»",
    description:
      "Авторская полигональная миниатюра «После полуночи» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/midnight-screen-figurine.webp",
  },
  "star-courier": {
    key: "star-courier",
    label: "3D-статуэтка «Звёздный курьер»",
    description:
      "Авторская полигональная миниатюра «Звёздный курьер» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/star-courier-figurine.webp",
  },
  "quiet-harbor": {
    key: "quiet-harbor",
    label: "3D-статуэтка «Тихая гавань»",
    description:
      "Авторская полигональная миниатюра «Тихая гавань» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/quiet-harbor-figurine.webp",
  },
  "sky-castle": {
    key: "sky-castle",
    label: "3D-статуэтка «Замок за облаками»",
    description:
      "Авторская полигональная миниатюра «Замок за облаками» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/sky-castle-figurine.webp",
  },
  "above-credits": {
    key: "above-credits",
    label: "3D-статуэтка «Выше титров»",
    description:
      "Авторская полигональная миниатюра «Выше титров» с объёмными деталями и собственной подставкой.",
    preview: "/images/collectibles/above-credits-figurine.webp",
  },
} as const;
export type FigurineId = keyof typeof COLLECTIBLE_FIGURINES;
export function figurineFor(id: string) {
  return Object.hasOwn(COLLECTIBLE_FIGURINES, id)
    ? COLLECTIBLE_FIGURINES[id as FigurineId]
    : null;
}
export function hasFigurine(id: string): id is FigurineId {
  return Object.hasOwn(COLLECTIBLE_FIGURINES, id);
}
