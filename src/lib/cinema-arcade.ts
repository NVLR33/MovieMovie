import type { Film } from "./data";
import { buildPracticeRound, gameModes } from "./cinema-practice";

export type ArcadeKind =
  | "quiz"
  | "word"
  | "letters"
  | "anagram"
  | "timeline"
  | "duel"
  | "groups";
export type ArcadeTitle = Pick<
  Film,
  "id" | "title" | "year" | "poster" | "rating"
>;
export type ArcadePuzzle = {
  id: string;
  mode: string;
  kind: ArcadeKind;
  prompt: string;
  answer: string;
  explanation: string;
  hint: string;
  movieId: number;
  poster?: string;
  options?: string[];
  titles?: ArcadeTitle[];
  groups?: { label: string; ids: number[] }[];
  tiles?: string[];
};
export const arcadeRules: Record<
  string,
  { mechanic: string; instruction: string }
> = {
  story: {
    mechanic: "Сюжет по частям",
    instruction:
      "Узнай историю по описанию. Если нужно, открой описание целиком.",
  },
  year: {
    mechanic: "Киновикторина",
    instruction: "Вспомни год премьеры. После ответа покажем данные каталога.",
  },
  director: {
    mechanic: "Киновикторина",
    instruction: "Вспомни, кто стоит по другую сторону камеры.",
  },
  genre: {
    mechanic: "Киновикторина",
    instruction:
      "Выбери один из жанров этой истории. У фильма может быть несколько жанров.",
  },
  poster: {
    mechanic: "Прояви постер",
    instruction:
      "Узнай обложку сквозь размытие. Можно проявить её, если понадобится подсказка.",
  },
  duration: {
    mechanic: "Киновикторина",
    instruction:
      "Угадай длительность из карточки. У сериала это каталожная длительность серии.",
  },
  country: {
    mechanic: "Киновикторина",
    instruction: "Выбери страну или список стран, указанный в каталоге.",
  },
  original: {
    mechanic: "Киновикторина",
    instruction: "Свяжи знакомое название с оригинальным.",
  },
  category: {
    mechanic: "Киновикторина",
    instruction: "Фильм, сериал, анимация? Выбери категорию из каталога.",
  },
  higher: {
    mechanic: "Дуэль обложек",
    instruction:
      "Две истории, две скрытые оценки. Выбери ту, у которой оценка зрителей каталога выше.",
  },
  wordle: {
    mechanic: "6 попыток",
    instruction:
      "Введи название из каталога: зелёная буква на месте, жёлтая есть в другом месте, серая отсутствует. Пробелы и знаки не учитываются, Е и Ё равнозначны.",
  },
  hangman: {
    mechanic: "Открой буквы",
    instruction:
      "Открывай буквы названия. Можно ошибиться шесть раз. Повторная буква не отнимает попытку.",
  },
  anagram: {
    mechanic: "Собери название",
    instruction:
      "Нажимай на буквы по порядку или введи название с клавиатуры. Три проверки. Пробелы и знаки не учитываются.",
  },
  truths: {
    mechanic: "Две правды · одна ложь",
    instruction:
      "Из трёх утверждений два верны. Найди единственную ложь и узнай настоящий факт.",
  },
  chrono: {
    mechanic: "Собери хронологию",
    instruction:
      "Расставь четыре истории от самой ранней к самой новой. Кнопки со стрелками работают и на телефоне, и с клавиатуры.",
  },
  connections: {
    mechanic: "Найди две группы",
    instruction:
      "Найди истории одного из двух указанных жанров. Выдели группу и проверь. Три ошибки на всё поле.",
  },
};
export function arcadeShuffle<T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(random() * (i + 1))));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export const normalizeCinemaTitle = (value: string) =>
  value
    .normalize("NFKC")
    .toLocaleUpperCase("ru-RU")
    .replace(/Ё/g, "Е")
    .replace(/[^А-ЯA-Z0-9]/g, "");
export type LetterMark = "exact" | "present" | "absent";
/** Consume duplicates only once, after reserving every exact match. */
export function cinemaLetterFeedback(
  answer: string,
  guess: string,
): LetterMark[] {
  const target = [...normalizeCinemaTitle(answer)],
    input = [...normalizeCinemaTitle(guess)];
  const counts = new Map<string, number>();
  const result: LetterMark[] = input.map((letter, i) =>
    letter === target[i] ? "exact" : "absent",
  );
  target.forEach((letter, i) => {
    if (result[i] !== "exact")
      counts.set(letter, (counts.get(letter) || 0) + 1);
  });
  input.forEach((letter, i) => {
    if (result[i] !== "exact" && (counts.get(letter) || 0) > 0) {
      result[i] = "present";
      counts.set(letter, counts.get(letter)! - 1);
    }
  });
  return result;
}
export function moveCinemaTitle(
  order: readonly number[],
  from: number,
  to: number,
) {
  if (from < 0 || to < 0 || from >= order.length || to >= order.length)
    return [...order];
  const out = [...order];
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}
export function matchesCinemaGroup(
  ids: readonly number[],
  groups: NonNullable<ArcadePuzzle["groups"]>,
) {
  if (new Set(ids).size !== ids.length) return -1;
  return groups.findIndex(
    (group) =>
      group.ids.length === ids.length &&
      group.ids.every((id) => ids.includes(id)),
  );
}
const tags = (value: string) => [
  ...new Set(
    value
      .split(",")
      .map((v) => v.trim().toLocaleLowerCase())
      .filter(Boolean),
  ),
];
const validYear = (f: Film) => Number.isInteger(f.year) && f.year > 0;
const detail = (f: Film) =>
  [f.category, validYear(f) ? String(f.year) : "", f.genre]
    .filter(Boolean)
    .join(" · ");
const title = (f: Film): ArcadeTitle => ({
  id: f.id,
  title: f.title,
  poster: f.poster,
  year: f.year,
  rating: f.rating,
});
/** Removes the answer when catalogue descriptions contain their own title. */
export function cinemaStoryClue(
  film: Pick<Film, "title" | "originalTitle" | "description">,
) {
  let clue = film.description.trim();
  for (const value of [film.title, film.originalTitle]) {
    if (!value?.trim()) continue;
    const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    clue = clue.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu"),
      "эта история",
    );
  }
  return clue;
}
/** Public-catalogue practice only. No timers, fabricated metadata, profile currency or padded repeat rounds. */
export function buildArcadeSession(
  films: readonly Film[],
  mode: string,
  random: () => number = Math.random,
): ArcadePuzzle[] {
  if (!gameModes.some((g) => g.id === mode)) return [];
  const usable = [
    ...new Map(
      films
        .filter((f) => f.title.trim())
        .map((f) => [f.title.trim().toLocaleLowerCase(), f]),
    ).values(),
  ];
  const candidates = arcadeShuffle(usable, random),
    puzzles: ArcadePuzzle[] = [];
  const add = (p: ArcadePuzzle) => {
    if (!puzzles.some((x) => x.id === p.id)) puzzles.push(p);
  };
  const base = (f: Film, kind: ArcadeKind, prompt: string): ArcadePuzzle => ({
    id: `${mode}:${f.id}`,
    mode,
    kind,
    prompt,
    answer: f.title,
    movieId: f.id,
    hint: detail(f),
    explanation: `«${f.title}» — ${detail(f)}.`,
  });
  if (["wordle", "hangman", "anagram"].includes(mode)) {
    const seenWords = new Set<string>();
    for (const f of candidates) {
      const word = normalizeCinemaTitle(f.title),
        max = mode === "wordle" ? 12 : mode === "anagram" ? 24 : 42;
      if (
        word.length < 3 ||
        word.length > max ||
        new Set(word).size < 2 ||
        seenWords.has(word)
      )
        continue;
      seenWords.add(word);
      const p = base(
        f,
        mode === "wordle" ? "word" : mode === "hangman" ? "letters" : "anagram",
        mode === "wordle"
          ? "Какое название загадано?"
          : mode === "hangman"
            ? "Верни название на афишу."
            : "Буквы перепутались. Соберёшь?",
      );
      p.tiles = arcadeShuffle([...word], random);
      if (p.tiles.join("") === word) p.tiles.push(p.tiles.shift()!);
      add(p);
      if (puzzles.length === 5) break;
    }
    return puzzles;
  }
  if (mode === "higher") {
    for (const f of candidates.filter(
      (f) => f.ratingCount > 0 && f.rating > 0 && Number.isFinite(f.rating),
    )) {
      const other = arcadeShuffle(
        usable.filter(
          (x) =>
            x.id !== f.id &&
            x.ratingCount > 0 &&
            x.rating > 0 &&
            Number.isFinite(x.rating) &&
            x.rating !== f.rating,
        ),
        random,
      )[0];
      if (!other) continue;
      const pair = arcadeShuffle([f, other], random),
        winner = f.rating > other.rating ? f : other;
      add({
        ...base(winner, "duel", "Какую историю оценили выше?"),
        id: `higher:${[f.id, other.id].sort((a, b) => a - b).join("-")}`,
        hint: "Речь об оценках зрителей каталога, не о рейтинге внешних сервисов.",
        titles: pair.map(title),
        explanation:
          pair
            .map(
              (x) =>
                `«${x.title}» — ${x.rating.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}`,
            )
            .join(" · ") + ". Оценки зрителей каталога.",
      });
      if (puzzles.length === 5) break;
    }
    return puzzles;
  }
  if (mode === "chrono") {
    for (let attempt = 0; attempt < 30 && puzzles.length < 5; attempt++) {
      const years = new Map<number, Film>();
      for (const f of arcadeShuffle(candidates.filter(validYear), random))
        if (!years.has(f.year)) years.set(f.year, f);
      const selected = [...years.values()].slice(0, 4);
      if (selected.length < 4) break;
      const chronological = [...selected].sort((a, b) => a.year - b.year);
      let order = arcadeShuffle(selected, random);
      if (order.every((f, i) => f.id === chronological[i].id))
        order = [...order.slice(1), order[0]];
      add({
        ...base(
          chronological[0],
          "timeline",
          "От первой премьеры — к последней.",
        ),
        id: `chrono:${selected
          .map((f) => f.id)
          .sort((a, b) => a - b)
          .join("-")}`,
        titles: order.map(title),
        hint: "Четыре разных года. Однозначный порядок без ничьих.",
        explanation: chronological
          .map((f) => `${f.year} — «${f.title}»`)
          .join(" → "),
      });
    }
    return puzzles;
  }
  if (mode === "connections") {
    const genres = arcadeShuffle(
      [...new Set(usable.flatMap((f) => tags(f.genre)))],
      random,
    );
    for (let a = 0; a < genres.length && puzzles.length < 5; a++)
      for (let b = a + 1; b < genres.length && puzzles.length < 5; b++) {
        const left = arcadeShuffle(
          usable.filter(
            (f) =>
              tags(f.genre).includes(genres[a]) &&
              !tags(f.genre).includes(genres[b]),
          ),
          random,
        );
        const right = arcadeShuffle(
          usable.filter(
            (f) =>
              tags(f.genre).includes(genres[b]) &&
              !tags(f.genre).includes(genres[a]),
          ),
          random,
        );
        const size = Math.min(left.length, right.length) >= 4 ? 4 : 3;
        if (left.length < size || right.length < size) continue;
        const groups = [
          { label: genres[a], ids: left.slice(0, size).map((f) => f.id) },
          { label: genres[b], ids: right.slice(0, size).map((f) => f.id) },
        ];
        add({
          ...base(left[0], "groups", `Две группы по ${size}. Найди общее.`),
          id: `connections:${genres[a]}:${genres[b]}`,
          titles: arcadeShuffle(
            [...left.slice(0, size), ...right.slice(0, size)],
            random,
          ).map(title),
          groups,
          hint: `Два жанра: ${genres[a]} и ${genres[b]}. На поле нет историй, относящихся сразу к обоим.`,
          explanation: groups
            .map(
              (g) =>
                `${g.label}: ${usable
                  .filter((f) => g.ids.includes(f.id))
                  .map((f) => f.title)
                  .join(", ")}`,
            )
            .join(" / "),
        });
      }
    return puzzles;
  }
  if (mode === "truths") {
    for (const f of candidates.filter(
      (f) =>
        validYear(f) &&
        f.duration > 0 &&
        Number.isFinite(f.duration) &&
        f.category.trim(),
    )) {
      const falseFact = `Хронометраж — ${f.duration + 15} мин`;
      add({
        ...base(f, "quiz", `Две правды и одна ложь о «${f.title}». Где ложь?`),
        answer: falseFact,
        options: arcadeShuffle(
          [`Год премьеры — ${f.year}`, `Категория — ${f.category}`, falseFact],
          random,
        ),
        explanation: `На самом деле у «${f.title}» в каталоге указан хронометраж ${f.duration} мин. Год — ${f.year}, категория — ${f.category}.`,
      });
      if (puzzles.length === 5) break;
    }
    return puzzles;
  }
  const source = usable.filter((f) =>
    mode === "year"
      ? validYear(f)
      : mode === "duration"
        ? f.duration > 0 && Number.isFinite(f.duration)
        : true,
  );
  for (const q of buildPracticeRound(
    mode === "story"
      ? source.map((f) => ({ ...f, description: cinemaStoryClue(f) }))
      : source,
    mode,
    random,
  )) {
    const f = usable.find((f) => f.id === q.movieId);
    if (!f) continue;
    const p = base(
      f,
      "quiz",
      mode === "story" ? cinemaStoryClue(f).slice(0, 600) : q.question,
    );
    p.hint =
      mode === "year"
        ? `Десятилетие: ${Math.floor(f.year / 10) * 10}-е.`
        : mode === "genre"
          ? [f.category, f.year].filter(Boolean).join(" · ")
          : mode === "category"
            ? [f.genre, f.year].filter(Boolean).join(" · ")
            : mode === "duration"
              ? `От ${Math.floor(f.duration / 30) * 30} до ${Math.floor(f.duration / 30) * 30 + 30} минут по каталогу.`
              : p.hint;
    add({
      ...p,
      answer: q.correct,
      options: q.options,
      poster: q.poster,
      explanation:
        mode === "story" || mode === "poster"
          ? p.explanation
          : `«${f.title}»: ${q.correct}. ${detail(f)}.`,
    });
  }
  return puzzles;
}

export type ArcadeRecord = { played: number; best: number; total: number };
export function parseArcadeRecords(raw: string): Record<string, ArcadeRecord> {
  try {
    const input = JSON.parse(raw),
      out: Record<string, ArcadeRecord> = {};
    if (!input || typeof input !== "object") return out;
    for (const { id } of gameModes) {
      const value = input[id];
      if (
        value &&
        Number.isSafeInteger(value.played) &&
        value.played > 0 &&
        value.played < 1000000 &&
        Number.isInteger(value.best) &&
        Number.isInteger(value.total) &&
        value.total >= 1 &&
        value.total <= 5 &&
        value.best >= 0 &&
        value.best <= value.total
      )
        out[id] = {
          played: value.played,
          best: value.best,
          total: value.total,
        };
    }
    return out;
  } catch {
    return {};
  }
}
