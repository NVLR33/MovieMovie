import { randomInt, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { RequestError } from "./request-validation";
import { botName, publicText, type BotReply } from "./telegram-assistant";
import {
  DAILY_QUIZ_XP,
  DUEL_ROUND_MS,
  duelRound,
  publicQuestion,
  quizDate,
  rankedQuestions,
  type RankedQuestion,
} from "./telegram-quiz";
import { syncUserTitles } from "./user-titles-server";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Queryable = Pick<Tx, "execute">;
async function rows<T>(tx: Queryable, q: ReturnType<typeof sql>) {
  return (await tx.execute(q)).rows as T[];
}
async function clock(tx: Queryable) {
  return Number(
    (
      await rows<{ ms: string }>(
        tx,
        sql`SELECT extract(epoch from clock_timestamp())*1000 ms`,
      )
    )[0].ms,
  );
}
async function questions(tx: Queryable, n: number) {
  const films = await rows<{
    id: number;
    title: string;
    year: number;
    director: string | null;
    country: string | null;
  }>(tx, sql`SELECT id,title,year,director,country FROM mg_movies ORDER BY id`);
  const generated = rankedQuestions(
    films,
    n,
    () => randomInt(0, 0x100000000) / 0x100000000,
  );
  if (generated.length !== n)
    throw new RequestError(
      "Для квиза пока мало разных данных каталога. Попробуй позже.",
      503,
    );
  return generated;
}
export async function dailyQuestion(tx: Queryable = db) {
  const day = quizDate(new Date(await clock(tx)));
  let row = (
    await rows<{ day: string; question: RankedQuestion }>(
      tx,
      sql`SELECT * FROM mg_tg_daily_quizzes WHERE day=${day}`,
    )
  )[0];
  if (!row) {
    const [q] = await questions(tx, 1);
    await tx.execute(
      sql`INSERT INTO mg_tg_daily_quizzes(day,question) VALUES(${day},${JSON.stringify(q)}::jsonb) ON CONFLICT DO NOTHING`,
    );
    row = (
      await rows<{ day: string; question: RankedQuestion }>(
        tx,
        sql`SELECT * FROM mg_tg_daily_quizzes WHERE day=${day}`,
      )
    )[0];
  }
  return row;
}
export async function dailySnapshot(userId: number, tx: Queryable = db) {
  const daily = await dailyQuestion(tx),
    attempt = (
      await rows<{ choice: number; correct: boolean; xp: number }>(
        tx,
        sql`SELECT choice,correct,xp FROM mg_tg_daily_attempts WHERE user_id=${userId} AND day=${daily.day}`,
      )
    )[0];
  return {
    day: daily.day,
    question: publicQuestion(daily.question),
    reward: DAILY_QUIZ_XP,
    attempt: attempt
      ? {
          ...attempt,
          correctIndex: daily.question.correct,
          explanation: daily.question.explanation,
        }
      : null,
  };
}
export async function answerDailyInTransaction(
  tx: Tx,
  userId: number,
  day: string,
  choice: number,
) {
  await tx.execute(sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`);
  const daily = await dailyQuestion(tx);
  if (day !== daily.day)
    throw new RequestError(
      "Этот квиз завершён. Открой сегодняшний вопрос через /quiz.",
      409,
    );
  if (!Number.isInteger(choice) || choice < 0 || choice > 3)
    throw new RequestError("Выбери вариант ответа");
  const correct = choice === daily.question.correct,
    xp = correct ? DAILY_QUIZ_XP : 0;
  const inserted = await rows(
    tx,
    sql`INSERT INTO mg_tg_daily_attempts(user_id,day,choice,correct,xp) VALUES(${userId},${day},${choice},${correct},${xp}) ON CONFLICT(user_id,day) DO NOTHING RETURNING id`,
  );
  if (inserted.length && xp) {
    await tx.execute(
      sql`UPDATE mg_users SET xp=coalesce(xp,0)+${xp} WHERE id=${userId}`,
    );
    await syncUserTitles(tx, userId);
  }
  return dailySnapshot(userId, tx);
}
export async function answerDaily(userId: number, day: string, choice: number) {
  return db.transaction((tx) =>
    answerDailyInTransaction(tx, userId, day, choice),
  );
}
export async function dailyBotReply(
  userId: number,
  tx: Queryable = db,
): Promise<BotReply> {
  const state = await dailySnapshot(userId, tx);
  if (state.attempt)
    return {
      text: `Квиз ${state.day} уже сыгран. ${state.attempt.correct ? "Верно!" : "Сегодня без попадания."} +${state.attempt.xp} XP.\n${state.attempt.explanation}\nСледующий вопрос — в новый день UTC.`,
    };
  return {
    text: `🎬 Вопрос дня · ${state.day}\n\n${publicText(state.question.prompt, 1200)}\n\nОдна попытка. Верный ответ: +${DAILY_QUIZ_XP} XP на сайте. День меняется в 00:00 UTC.`,
    reply_markup: {
      inline_keyboard: state.question.options.map((text, i) => [
        { text: publicText(text, 90), callback_data: `quiz:${state.day}:${i}` },
      ]),
    },
  };
}
export async function queueDailyQuizzes() {
  if (process.env.TELEGRAM_MINI_APP_ENABLED !== "true") return 0;
  const candidates = await rows<{ user_id: number; telegram_id: string }>(
    db,
    sql`SELECT c.user_id,c.telegram_id FROM mg_telegram_connections c JOIN mg_users u ON u.id=c.user_id WHERE c.enabled AND c.daily_quiz AND NOT u.is_suspended AND extract(hour from now() AT TIME ZONE c.quiz_timezone)=c.quiz_hour AND NOT EXISTS(SELECT 1 FROM mg_telegram_outbox o WHERE o.dedupe_key='daily:'||c.user_id||':'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')) AND NOT EXISTS(SELECT 1 FROM mg_tg_daily_attempts a WHERE a.user_id=c.user_id AND a.day=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')) ORDER BY c.user_id LIMIT 50`,
  );
  if (!candidates.length) return 0;
  const daily = await dailyQuestion();
  let queued = 0;
  for (const c of candidates) {
    const reply = await dailyBotReply(c.user_id);
    const inserted = await rows(
      db,
      sql`INSERT INTO mg_telegram_outbox(user_id,chat_id,category,payload,quiz_day,dedupe_key) VALUES(${c.user_id},${c.telegram_id},'daily',${JSON.stringify(reply)}::jsonb,${daily.day},${`daily:${c.user_id}:${daily.day}`}) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id`,
    );
    queued += inserted.length;
  }
  return queued;
}

type Duel = {
  id: string;
  host_id: number;
  guest_id: number | null;
  questions: RankedQuestion[];
  host_ready: boolean;
  guest_ready: boolean;
  phase: string;
  starts_at: Date | null;
  expires_at: Date;
};
export function duelLink(id: string) {
  const name = botName();
  if (!name) throw new RequestError("Mini App пока не настроено", 503);
  return `https://t.me/${name}?startapp=duel_${id}`;
}
function duelId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
      value,
    )
  )
    throw new RequestError("Неверная ссылка дуэли");
  return value;
}
async function loadDuel(tx: Queryable, id: unknown) {
  const row = (
    await rows<Duel>(
      tx,
      sql`SELECT * FROM mg_tg_duels WHERE id=${duelId(id)} FOR UPDATE`,
    )
  )[0];
  if (!row) throw new RequestError("Дуэль не найдена", 404);
  return row;
}
async function duelView(tx: Queryable, d: Duel, userId: number) {
  if (userId !== d.host_id && userId !== d.guest_id)
    throw new RequestError("Эта дуэль доступна только участникам", 403);
  const now = await clock(tx),
    start = d.starts_at ? new Date(d.starts_at).getTime() : null,
    round = duelRound(start, now),
    expired = now >= new Date(d.expires_at).getTime(),
    finished = round >= 5 || expired;
  const answers = await rows<{
    user_id: number;
    round: number;
    choice: number;
    correct: boolean;
    elapsed_ms: number;
  }>(
    tx,
    sql`SELECT user_id,round,choice,correct,elapsed_ms FROM mg_tg_duel_answers WHERE duel_id=${d.id}`,
  );
  const names = await rows<{ id: number; username: string }>(
    tx,
    sql`SELECT id,username FROM mg_users WHERE id IN (${d.host_id},${d.guest_id ?? d.host_id})`,
  );
  const mine = answers.find((a) => a.user_id === userId && a.round === round),
    q = d.questions[round];
  const players = [d.host_id, d.guest_id]
    .filter((x): x is number => x !== null)
    .map((id) => ({
      id,
      name: names.find((n) => n.id === id)?.username || "Киноман",
      ready: id === d.host_id ? d.host_ready : d.guest_ready,
      answered: answers.filter((a) => a.user_id === id).length,
      ...(finished
        ? {
            score: answers.filter((a) => a.user_id === id && a.correct).length,
            timeMs: answers
              .filter((a) => a.user_id === id && a.correct)
              .reduce((sum, a) => sum + a.elapsed_ms, 0),
          }
        : {}),
    }));
  const sorted = finished
    ? [...players].sort(
        (a, b) =>
          (b.score ?? 0) - (a.score ?? 0) || (a.timeMs ?? 0) - (b.timeMs ?? 0),
      )
    : [];
  const winner =
    finished &&
    players.length === 2 &&
    (sorted[0].score !== sorted[1].score ||
      sorted[0].timeMs !== sorted[1].timeMs)
      ? sorted[0].id
      : null;
  return {
    id: d.id,
    shareUrl: duelLink(d.id),
    hostId: d.host_id,
    phase:
      d.phase === "cancelled" ? "cancelled" : finished ? "finished" : d.phase,
    players,
    serverNow: now,
    startsAt: start,
    round,
    roundEndsAt:
      start !== null && round >= 0 && round < 5
        ? start + (round + 1) * DUEL_ROUND_MS
        : null,
    question:
      d.phase === "playing" && !finished && q && !mine
        ? publicQuestion(q)
        : null,
    answer: mine
      ? {
          choice: mine.choice,
          correct: mine.correct,
          explanation: q.explanation,
        }
      : null,
    winner,
    review: finished
      ? d.questions.map((p, i) => ({
          ...publicQuestion(p),
          correctIndex: p.correct,
          explanation: p.explanation,
          mine:
            answers.find((a) => a.user_id === userId && a.round === i)
              ?.choice ?? null,
        }))
      : null,
  };
}
export async function createDuel(userId: number) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT id FROM mg_users WHERE id=${userId} FOR UPDATE`,
    );
    const recent = await rows<{ n: number }>(
      tx,
      sql`SELECT count(*)::int n FROM mg_tg_duels WHERE host_id=${userId} AND created_at>now()-interval '10 minutes'`,
    );
    if (recent[0].n >= 3)
      throw new RequestError(
        "Не больше трёх дуэлей за 10 минут. Доиграй текущую.",
        429,
      );
    const qs = await questions(tx, 5),
      id = randomUUID();
    await tx.execute(
      sql`INSERT INTO mg_tg_duels(id,host_id,questions) VALUES(${id},${userId},${JSON.stringify(qs)}::jsonb)`,
    );
    return duelView(tx, await loadDuel(tx, id), userId);
  });
}
export async function duelAction(
  userId: number,
  body: Record<string, unknown>,
) {
  return db.transaction(async (tx) => {
    const d = await loadDuel(tx, body.duelId),
      now = await clock(tx);
    if (now >= new Date(d.expires_at).getTime() && body.action !== "read")
      throw new RequestError("Срок приглашения истёк", 410);
    if (
      body.action === "join" &&
      userId !== d.host_id &&
      userId !== d.guest_id
    ) {
      if (d.phase !== "waiting" || d.guest_id !== null)
        throw new RequestError("Место уже занято", 409);
      const friends = await rows(
        tx,
        sql`SELECT 1 FROM mg_friendships WHERE status='accepted' AND ((from_id=${userId} AND to_id=${d.host_id}) OR (to_id=${userId} AND from_id=${d.host_id})) LIMIT 1`,
      );
      if (!friends.length)
        throw new RequestError(
          "Для дуэли сначала добавь автора в друзья на сайте.",
          403,
        );
      await tx.execute(
        sql`UPDATE mg_tg_duels SET guest_id=${userId} WHERE id=${d.id}`,
      );
      d.guest_id = userId;
    }
    if (userId !== d.host_id && userId !== d.guest_id)
      throw new RequestError("Эта дуэль доступна только участникам", 403);
    if (body.action === "ready") {
      if (d.phase !== "waiting")
        throw new RequestError("Матч уже начался", 409);
      if (userId === d.host_id) d.host_ready = true;
      else d.guest_ready = true;
      if (d.guest_id && d.host_ready && d.guest_ready) {
        d.phase = "playing";
        d.starts_at = new Date(now + 5000);
      }
      await tx.execute(
        sql`UPDATE mg_tg_duels SET host_ready=${d.host_ready},guest_ready=${d.guest_ready},phase=${d.phase},starts_at=${d.starts_at?.toISOString() ?? null} WHERE id=${d.id}`,
      );
    } else if (body.action === "cancel") {
      if (userId !== d.host_id || d.phase !== "waiting")
        throw new RequestError(
          "Отменить можно только своё приглашение до старта",
          403,
        );
      await tx.execute(
        sql`UPDATE mg_tg_duels SET phase='cancelled' WHERE id=${d.id}`,
      );
      d.phase = "cancelled";
    } else if (body.action === "answer") {
      const round = duelRound(
        d.starts_at ? new Date(d.starts_at).getTime() : null,
        now,
      );
      if (
        d.phase !== "playing" ||
        round < 0 ||
        round >= 5 ||
        body.round !== round
      )
        throw new RequestError("Этот раунд уже закрыт или ещё не начался", 409);
      const choice = body.choice;
      if (
        typeof choice !== "number" ||
        !Number.isInteger(choice) ||
        choice < 0 ||
        choice > 3
      )
        throw new RequestError("Неверный ответ");
      const elapsed = Math.max(
        0,
        Math.min(
          DUEL_ROUND_MS,
          Math.floor(
            now - new Date(d.starts_at!).getTime() - round * DUEL_ROUND_MS,
          ),
        ),
      );
      await tx.execute(
        sql`INSERT INTO mg_tg_duel_answers(duel_id,user_id,round,choice,correct,elapsed_ms) VALUES(${d.id},${userId},${round},${choice},${choice === d.questions[round].correct},${elapsed}) ON CONFLICT(duel_id,user_id,round) DO NOTHING`,
      );
    } else if (
      !["read", "join", "ready", "cancel"].includes(String(body.action))
    )
      throw new RequestError("Неизвестное действие");
    return duelView(tx, d, userId);
  });
}
