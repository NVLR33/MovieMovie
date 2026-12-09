import { newCinemaSession, parseCinemaSession, sessionPosition, synchronizedSource, MAX_CINEMA_SECONDS, type CinemaSession } from './shared-cinema-session';
import { randomBytes, randomInt } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { DEFAULT_CHOICE_RULES, parseChoiceRules, choiceRuleReasons, type ChoiceRules, type ChoiceRuleMaterial } from './shared-choice-rules';
import { databaseId, RequestError } from './request-validation';
import { CHOICE_LIMITS, mutualChoiceIds, validChoiceId, type ChoicePhase, type ChoiceSnapshot, type ChoiceRoomList, type ChoiceVote, type ChoiceWatchlistPage } from './shared-choice';

// Small SQL interface also permits real PostgreSQL-compatible integration tests without app auth.
export type ChoiceDb = { execute: (query: SQL) => PromiseLike<{ rows: unknown[] }> };
async function query<T>(tx: ChoiceDb, statement: SQL): Promise<{ rows: T[] }> {
  return await tx.execute(statement) as { rows: T[] };
}
async function cinemaNow(tx: ChoiceDb): Promise<number> {
  return (await query<{ now: number }>(tx, sql`select floor(extract(epoch from clock_timestamp())*1000)::float8 as now`)).rows[0].now;
}
type Room = { cinema_session: CinemaSession | null; choice_rules: ChoiceRules; id: string; host_id: number; movie_id: number | null; choice_phase: ChoicePhase; choice_version: number; choice_round: number; choice_movie_ids: number[]; choice_expires_at: Date | string; expired: boolean };

export async function requireSharedChoice(tx: ChoiceDb) {
  const result = await query<{ ready: boolean }>(tx, sql`select
    to_regclass('public.mg_room_choice_members') is not null and
    to_regclass('public.mg_room_choice_ballots') is not null and
    exists (select 1 from pg_attribute where attrelid=to_regclass('public.mg_room_choice_ballots') and attname='rewatch' and not attisdropped) and
    (select count(*)=7 from pg_attribute where attrelid=to_regclass('public.mg_watch_rooms')
      and attname in ('choice_phase','choice_version','choice_round','choice_movie_ids','choice_expires_at','choice_rules','cinema_session') and not attisdropped) as ready`);
  if (!result.rows[0]?.ready) throw new RequestError('Общий выбор ещё не настроен: администратору нужно применить миграции shared-choice, shared-choice-rewatch, shared-choice-rules и shared-cinema-session. Локальный кинозал доступен отдельно.', 503);
}
function titleIds(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > CHOICE_LIMITS.titles) throw new RequestError(`Выбери от 1 до ${CHOICE_LIMITS.titles} тайтлов`);
  const ids = value.map(id => databaseId(id));
  if (new Set(ids).size !== ids.length) throw new RequestError('Тайтлы не должны повторяться');
  return ids;
}
function submittedRules(value: unknown) {
  try { return parseChoiceRules(value); }
  catch (error) { throw new RequestError((error as Error).message); }
}
async function titleMetadata(tx: ChoiceDb, ids: number[], lock = false) {
  return (await query<ChoiceRuleMaterial & { id: number }>(tx, sql`select id,category,duration,episodes,genre from mg_movies where id in (${sql.join(ids.map(id => sql`${id}`), sql`,`)}) order by id ${lock ? sql`for share` : sql``}`)).rows;
}
async function ruleBlockers(tx: ChoiceDb, ids: number[], rules: ChoiceRules) {
  const films = await titleMetadata(tx, ids);
  return ids.flatMap(movieId => {
    const film = films.find(item => item.id === movieId);
    const reasons = film ? choiceRuleReasons(film, rules) : ['Материал удалён или недоступен'];
    return reasons.length ? [{ movieId, reasons }] : [];
  });
}
async function existingTitles(tx: ChoiceDb, ids: number[], rules: ChoiceRules) {
  const films = await titleMetadata(tx, ids, true);
  if (films.length !== ids.length) throw new RequestError('Один из тайтлов удалён. Вернись к подготовке и обнови список.', 409);
  for (const film of films) {
    const reasons = choiceRuleReasons(film, rules);
    if (reasons.length) throw new RequestError(`Тайтл №${film.id}: ${reasons.join('; ')}. Измени подборку или условия в подготовке.`, 409);
  }
}
/** Same ordered user locks as watch mutations; no private history is returned. */
async function validateProgramme(tx: ChoiceDb, room: Room, memberIds: number[], ids: number[]) {
  await tx.execute(sql`select id from mg_users where id in (${sql.join(memberIds.map(id => sql`${id}`), sql`,`)}) order by id for update`);
  await existingTitles(tx, ids, room.choice_rules);
  const votes = (await query<ChoiceVote>(tx, sql`select b.user_id as "userId",b.movie_id as "movieId",b.accept,b.rewatch,
    exists(select 1 from mg_watches w where w.user_id=b.user_id and w.movie_id=b.movie_id) as watched from mg_room_choice_ballots b where b.room_id=${room.id}`)).rows;
  if (mutualChoiceIds(ids, memberIds, votes).length !== ids.length) throw new RequestError('Допуск к просмотру изменился. Вернитесь к подготовке и подтвердите программу заново.', 409);
}
async function lockedRoom(tx: ChoiceDb, id: string) {
  const result = await query<Room>(tx, sql`select *, choice_expires_at <= now() as expired from mg_watch_rooms where id=${id} and choice_phase is not null for update`);
  const room = result.rows[0];
  if (!room) throw new RequestError('Общий выбор не найден', 404);
  if (room.expired) throw new RequestError('Срок ссылки истёк. Создай новый общий выбор.', 410);
  try { room.choice_rules = parseChoiceRules(room.choice_rules); room.cinema_session = parseCinemaSession(room.cinema_session); }
  catch { throw new RequestError('Данные условий или сеанса комнаты повреждены. Обратись к администратору.', 503); }
  return room;
}
async function snapshot(tx: ChoiceDb, room: Room, userId: number): Promise<ChoiceSnapshot> {
  const members = (await query<{ id: number; name: string }>(tx, sql`select u.id,u.username as name from mg_room_choice_members m join mg_users u on u.id=m.user_id where m.room_id=${room.id} order by m.id`)).rows;
  if (!members.some(member => member.id === userId)) throw new RequestError('Присоединись по приглашению, чтобы увидеть раунд', 403);
  const ballots = (await query<ChoiceVote>(tx, sql`select b.user_id as "userId",b.movie_id as "movieId",b.accept,b.rewatch,
    case when ${room.choice_phase === 'voting'} then exists(select 1 from mg_watches w where w.user_id=b.user_id and w.movie_id=b.movie_id) else false end as watched
    from mg_room_choice_ballots b where b.room_id=${room.id}`)).rows;
  const ids = room.choice_movie_ids;
  const watched = await query<{ movie_id: number }>(tx, sql`select distinct movie_id from mg_watches where user_id=${userId} and movie_id in (${sql.join(ids.map(id => sql`${id}`), sql`,`)})`);
  const blockers = room.choice_phase === 'setup' || room.choice_phase === 'voting' ? await ruleBlockers(tx, ids, room.choice_rules) : [];
  const completed = members.filter(member => ids.length && ids.every(id => ballots.some(vote => vote.userId === member.id && vote.movieId === id))).length;
  return {
    id: room.id, hostId: room.host_id, phase: room.choice_phase, version: room.choice_version, round: room.choice_round,
    session: room.cinema_session, serverNow: await cinemaNow(tx),
    winnerId: room.choice_phase === 'done' ? room.movie_id : null,
    memberIds: members.map(member => member.id), members, movieIds: ids,
    mine: Object.fromEntries(ballots.filter(vote => vote.userId === userId).map(vote => [vote.movieId, vote.accept])),
    watchedIds: watched.rows.map(row => row.movie_id),
    rewatchIds: ballots.filter(vote => vote.userId === userId && vote.accept && vote.rewatch).map(vote => vote.movieId),
    rules: room.choice_rules, ruleBlockers: blockers,
    completed,
    eligibleIds: completed === members.length && room.choice_phase === 'voting' && !blockers.length ? mutualChoiceIds(ids, members.map(member => member.id), ballots) : null,
    expiresAt: new Date(room.choice_expires_at).toISOString(),
  };
}

/** Always call inside ONE transaction. All membership/ballot/lifecycle writes lock the same room. */
export async function sharedChoiceCommand(tx: ChoiceDb, userId: number, body: Record<string, unknown>, chooseIndex: (max: number) => number = randomInt): Promise<ChoiceSnapshot | ChoiceRoomList | ChoiceWatchlistPage | { left: true }> {
  await requireSharedChoice(tx);
  const action = body.action;
  if (action === 'list') {
    const result = await query<{ id: string; phase: string; expiresAt: Date }>(tx, sql`select r.id,r.choice_phase as phase,r.choice_expires_at as "expiresAt" from mg_watch_rooms r join mg_room_choice_members m on m.room_id=r.id where m.user_id=${userId} and r.choice_phase in ('setup','voting','done') and r.choice_expires_at>now() order by r.updated_at desc,r.id limit 12`);
    return { rooms: result.rows.map(room => ({ ...room, expiresAt: new Date(room.expiresAt).toISOString() })) };
  }
  if (action === 'create') {
    const ids = titleIds(body.movieIds);
    const rules = submittedRules(body.rules === undefined ? DEFAULT_CHOICE_RULES : body.rules);
    // Per-host serialization closes the concurrent active-room quota race.
    await tx.execute(sql`select id from mg_users where id=${userId} for update`);
    const active = await query<{ n: number; recent: number }>(tx, sql`select count(*) filter(where choice_phase in ('setup','voting','done') and choice_expires_at>now())::int as n, count(*) filter(where choice_phase is not null and updated_at>now()-interval '1 day')::int as recent from mg_watch_rooms where host_id=${userId}`);
    if (active.rows[0].recent >= 20) throw new RequestError('Слишком много созданий комнат. Попробуй позже.', 429);
    if (active.rows[0].n >= CHOICE_LIMITS.activeRooms) throw new RequestError('Сначала закрой один из своих активных общих выборов', 429);
    await existingTitles(tx, ids, rules);
    const id = randomBytes(16).toString('hex');
    await tx.execute(sql`insert into mg_watch_rooms(id,host_id,movie_id,choice_phase,choice_movie_ids,choice_expires_at,choice_rules) values (${id},${userId},null,'setup',${sql.param(ids)}::integer[],now()+interval '7 days',${JSON.stringify(rules)}::jsonb)`);
    await tx.execute(sql`insert into mg_room_choice_members(room_id,user_id) values (${id},${userId})`);
    return snapshot(tx, await lockedRoom(tx, id), userId);
  }
  if (!validChoiceId(body.roomId)) throw new RequestError('Неверный код общего выбора');
  const room = await lockedRoom(tx, body.roomId);
  const membership = await query<{ user_id: number }>(tx, sql`select user_id from mg_room_choice_members where room_id=${room.id} order by id`);
  const memberIds = membership.rows.map(row => row.user_id);
  const isMember = memberIds.includes(userId);
  if (action === 'join') {
    if (room.choice_phase === 'closed') throw new RequestError('Ведущий закрыл общий выбор', 409);
    if (isMember) return snapshot(tx, room, userId); // Reconnect is idempotent in a frozen round.
    if (room.choice_phase !== 'setup') throw new RequestError('Состав раунда уже зафиксирован. Попроси ведущего вернуться к подготовке.', 409);
    if (memberIds.length >= CHOICE_LIMITS.members) throw new RequestError('В комнате уже 8 участников', 409);
    await tx.execute(sql`insert into mg_room_choice_members(room_id,user_id) values (${room.id},${userId})`);
  } else {
    if (!isMember) throw new RequestError('Нет доступа к этому раунду', 403);
    if (action === 'read') return snapshot(tx, room, userId);
    if (room.choice_phase === 'closed') throw new RequestError('Общий выбор закрыт', 409);
    if (action === 'watchlist') {
      if (room.choice_phase !== 'setup') throw new RequestError('Предлагать тайтлы можно только во время подготовки', 409);
      const after = body.afterMovieId === undefined ? 0 : databaseId(body.afterMovieId);
      // Only the authenticated member's own list. Neither body.userId nor host status grants access to someone else's list.
      const result = await query<{ movie_id: number }>(tx, sql`select distinct b.movie_id from mg_bookmarks b join mg_movies m on m.id=b.movie_id where b.user_id=${userId} and b.movie_id>${after} order by b.movie_id limit 41`);
      const page = result.rows.slice(0, 40);
      return { movieIds: page.map(row => row.movie_id), nextAfter: result.rows.length > 40 ? page[39].movie_id : null };
    }
    if (action === 'vote') {
      if (room.choice_phase !== 'voting' || body.round !== room.choice_round) throw new RequestError('Раунд изменился. Обнови страницу.', 409);
      const id = databaseId(body.movieId);
      if (!room.choice_movie_ids.includes(id) || typeof body.accept !== 'boolean') throw new RequestError('Неверный бюллетень');
      if (body.allowRewatch !== undefined && typeof body.allowRewatch !== 'boolean') throw new RequestError('Неверное согласие на пересмотр');
      // Match the existing watch/unwatch action's user lock, including first watch insertion.
      await tx.execute(sql`select id from mg_users where id=${userId} for update`);
      if (body.accept) await existingTitles(tx, [id], room.choice_rules);
      const history = await query<{ watched: boolean }>(tx, sql`select exists(select 1 from mg_watches where user_id=${userId} and movie_id=${id}) as watched`);
      const watched = history.rows[0].watched;
      if (body.accept && watched && body.allowRewatch !== true) throw new RequestError('Ты уже смотрел этот тайтл. Нужно явное согласие на пересмотр.', 409);
      if (body.accept && !watched && body.allowRewatch === true) throw new RequestError('Отметка просмотра изменилась. Обнови раунд и подтверди обычный выбор.', 409);
      const rewatch = body.accept && watched && body.allowRewatch === true;
      await tx.execute(sql`insert into mg_room_choice_ballots(room_id,user_id,movie_id,accept,rewatch) values (${room.id},${userId},${id},${body.accept},${rewatch}) on conflict(room_id,user_id,movie_id) do update set accept=excluded.accept,rewatch=excluded.rewatch`);
      // Ballots do not invalidate other participants' lifecycle version.
      return snapshot(tx, room, userId);
    }
    if (body.version !== room.choice_version) throw new RequestError('Состав или состояние изменились. Обнови раунд и повтори.', 409);
    if (action === 'nominate') {
      if (room.choice_phase !== 'setup') throw new RequestError('Состав тайтлов уже зафиксирован. Предложи их в следующей подготовке.', 409);
      const ids = titleIds(body.movieIds);
      const saved = await query<{ movie_id: number }>(tx, sql`select distinct b.movie_id from mg_bookmarks b join mg_movies m on m.id=b.movie_id where b.user_id=${userId} and b.movie_id in (${sql.join(ids.map(id => sql`${id}`), sql`,`)})`);
      if (saved.rows.length !== ids.length) throw new RequestError('Твой список изменился или тайтл удалён. Обнови личный список и выбери заново.', 409);
      const merged = [...new Set([...room.choice_movie_ids, ...ids])];
      if (merged.length > CHOICE_LIMITS.titles) throw new RequestError(`В общей подборке не больше ${CHOICE_LIMITS.titles} тайтлов. Обсудите с ведущим, что убрать.`, 409);
      if (merged.length === room.choice_movie_ids.length) return snapshot(tx, room, userId);
      await existingTitles(tx, ids, room.choice_rules);
      await tx.execute(sql`update mg_watch_rooms set choice_movie_ids=${sql.param(merged)}::integer[],choice_version=choice_version+1,updated_at=now() where id=${room.id}`);
      return snapshot(tx, await lockedRoom(tx, room.id), userId);
    }
    if (action === 'leave') {
      if (room.host_id === userId) throw new RequestError('Сначала передай роль ведущего или закрой общий выбор', 409);
      await tx.execute(sql`delete from mg_room_choice_members where room_id=${room.id} and user_id=${userId}`);
      await tx.execute(sql`delete from mg_room_choice_ballots where room_id=${room.id}`);
      await tx.execute(sql`update mg_watch_rooms set cinema_session=null,choice_phase='setup',choice_round=choice_round+1,choice_version=choice_version+1,movie_id=null,updated_at=now() where id=${room.id}`);
      return { left: true };
    }
    if (room.host_id !== userId) throw new RequestError('Это действие доступно только ведущему', 403);
    if (['source', 'playback', 'queue_order', 'next'].includes(action as string)) {
      const session = room.cinema_session;
      if (room.choice_phase !== 'done' || !session) throw new RequestError('Сначала утвердите общую программу', 409);
      if (body.sessionVersion !== session.revision) throw new RequestError('Сеанс обновился. Повтори действие по актуальному состоянию.', 409);
      const now = await cinemaNow(tx);
      const next: CinemaSession = { ...session, queueIds: [...session.queueIds], position: sessionPosition(session, now), updatedAt: now, revision: session.revision + 1 };
      if (action === 'source') {
        const source = body.source === null ? null : synchronizedSource(body.source);
        if (body.source !== null && !source) throw new RequestError('Для синхронизации поддерживается ссылка YouTube. Другие источники не подключаем как синхронные.');
        next.source = source; next.position = 0; next.state = 'paused';
      } else if (action === 'playback') {
        if (!session.source) throw new RequestError('Сначала укажи источник видео', 409);
        if (body.operation === 'play') next.state = 'playing';
        else if (body.operation === 'pause') next.state = 'paused';
        else if (body.operation === 'seek') {
          if (typeof body.position !== 'number' || !Number.isFinite(body.position) || body.position < 0 || body.position > MAX_CINEMA_SECONDS) throw new RequestError('Позиция должна быть от 0 до 86400 секунд');
          next.position = body.position;
        } else throw new RequestError('Неизвестная команда плеера');
        // Recheck public metadata and current rewatch consent before beginning/resuming playback.
        if (next.state === 'playing') await validateProgramme(tx, room, memberIds, [session.queueIds[session.index]]);
      } else if (action === 'next') {
        if (session.index + 1 >= session.queueIds.length) throw new RequestError('Это последний тайтл программы', 409);
        await validateProgramme(tx, room, memberIds, [session.queueIds[session.index + 1]]);
        next.index++; next.source = null; next.position = 0; next.state = 'paused';
      } else {
        const ids = titleIds(body.movieIds);
        const prefix = session.queueIds.slice(0, session.index + 1);
        if (ids.length !== session.queueIds.length || ids.some(id => !session.queueIds.includes(id)) || prefix.some((id, index) => ids[index] !== id)) throw new RequestError('Можно менять порядок только будущих тайтлов, не состав программы', 409);
        next.queueIds = ids;
      }
      await tx.execute(sql`update mg_watch_rooms set cinema_session=${JSON.stringify(next)}::jsonb,updated_at=now() where id=${room.id}`);
      return snapshot(tx, await lockedRoom(tx, room.id), userId);
    }
    if (action === 'rules') {
      if (room.choice_phase !== 'setup') throw new RequestError('Условия зафиксированы. Сначала вернись к подготовке и сбрось ответы.', 409);
      const rules = submittedRules(body.rules);
      // Never silently remove existing nominees: snapshot explains blockers, start stays disabled.
      await tx.execute(sql`update mg_watch_rooms set choice_rules=${JSON.stringify(rules)}::jsonb where id=${room.id}`);
    } else if (action === 'titles') {
      if (room.choice_phase !== 'setup') throw new RequestError('Сначала вернись к подготовке', 409);
      const ids = titleIds(body.movieIds); await existingTitles(tx, ids, room.choice_rules);
      await tx.execute(sql`update mg_watch_rooms set choice_movie_ids=${sql.param(ids)}::integer[] where id=${room.id}`);
    } else if (action === 'start') {
      if (room.choice_phase !== 'setup' || memberIds.length < 2) throw new RequestError('Нужны подготовка и хотя бы два участника', 409);
      await existingTitles(tx, room.choice_movie_ids, room.choice_rules);
      await tx.execute(sql`update mg_watch_rooms set choice_phase='voting',choice_round=choice_round+1 where id=${room.id}`);
    } else if (action === 'draw' || action === 'programme') {
      if (room.choice_phase !== 'voting') throw new RequestError('Раунд уже завершён или ещё не начат', 409);
      // Freeze watch mutations through the draw's linearization point. The watch API
      // takes the same user lock; deterministic order avoids cross-participant lock inversion.
      await tx.execute(sql`select id from mg_users where id in (${sql.join(memberIds.map(id => sql`${id}`), sql`,`)}) order by id for update`);
      await existingTitles(tx, room.choice_movie_ids, room.choice_rules);
      const state = await snapshot(tx, room, userId);
      if (!state.eligibleIds) throw new RequestError('Дождись ответов всех участников на каждый тайтл', 409);
      if (!state.eligibleIds.length) throw new RequestError('Нет общего пересечения. Вернитесь к подготовке и обсудите ограничения.', 409);
      const programme = action === 'programme' ? titleIds(body.movieIds) : [state.eligibleIds[chooseIndex(state.eligibleIds.length)]];
      if (programme.some(id => !state.eligibleIds!.includes(id))) throw new RequestError('В программе допустимы только единогласно одобренные тайтлы', 409);
      await tx.execute(sql`update mg_watch_rooms set choice_phase='done',movie_id=${programme[0]},cinema_session=${JSON.stringify(newCinemaSession(programme, await cinemaNow(tx), action === 'programme' ? 'programme' : 'random'))}::jsonb where id=${room.id}`);
    } else if (action === 'reset') {
      await tx.execute(sql`delete from mg_room_choice_ballots where room_id=${room.id}`);
      await tx.execute(sql`update mg_watch_rooms set cinema_session=null,choice_phase='setup',choice_round=choice_round+1,movie_id=null where id=${room.id}`);
    } else if (action === 'transfer') {
      const next = databaseId(body.userId);
      if (!memberIds.includes(next) || next === userId) throw new RequestError('Выбери другого участника');
      if (room.cinema_session) {
        const now = await cinemaNow(tx);
        const session = { ...room.cinema_session, state: 'paused', position: sessionPosition(room.cinema_session, now), updatedAt: now, revision: room.cinema_session.revision + 1 };
        await tx.execute(sql`update mg_watch_rooms set cinema_session=${JSON.stringify(session)}::jsonb where id=${room.id}`);
      }
      await tx.execute(sql`update mg_watch_rooms set host_id=${next} where id=${room.id}`);
    } else if (action === 'close') {
      await tx.execute(sql`update mg_watch_rooms set cinema_session=null,choice_phase='closed' where id=${room.id}`);
    } else throw new RequestError('Неизвестное действие');
  }
  await tx.execute(sql`update mg_watch_rooms set choice_version=choice_version+1,updated_at=now() where id=${room.id}`);
  return snapshot(tx, await lockedRoom(tx, room.id), userId);
}
