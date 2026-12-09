'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Film } from '@/lib/data';
import { catalogTokens } from '@/lib/catalog-filter';
import { CHOICE_LIMITS, sharedChoicePath, sharedChoiceReference, validChoiceId, type ChoiceSnapshot, type ChoiceRoomList } from '@/lib/shared-choice';
import { copyText } from '@/lib/browser-preferences';
import MaterialCover from '../movie/material-cover';
import SharedCinemaSession, { ProgrammeBuilder } from './shared-cinema-session';
import SharedChoiceWatchlist from './shared-choice-watchlist';
import SharedChoiceRules, { ChoiceRulesFields } from './shared-choice-rules';
import { DEFAULT_CHOICE_RULES, choiceRuleReasons, type ChoiceRules } from '@/lib/shared-choice-rules';

const endpoint = '/api/rooms/choice';
function TitlePicker({ films, initialIds = [], busy, blocked = false, rules = DEFAULT_CHOICE_RULES, submit }: { films: Film[]; initialIds?: number[]; busy: boolean; blocked?: boolean; rules?: ChoiceRules; submit: (ids: number[]) => void }) {
  const [ids, setIds] = useState(initialIds), [search, setSearch] = useState(''), [category, setCategory] = useState(''), [genre, setGenre] = useState(''), [minutes, setMinutes] = useState(0);
  const visible = films.filter(film => (!search || `${film.title} ${film.originalTitle ?? ''}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())) && (!category || film.category === category) && (!genre || catalogTokens(film.genre).includes(genre)) && (!minutes || ['Фильм', 'Мультфильм', 'Аниме-фильм'].includes(film.category) && film.duration > 0 && film.duration <= minutes));
  const invalidSelection = ids.some(id => { const film = films.find(item => item.id === id); return !film || choiceRuleReasons(film, rules).length > 0; });
  return <form className="shared-choice-picker" onSubmit={event => { event.preventDefault(); if (!busy && !blocked && !invalidSelection) submit(ids); }}>
    <div className="shared-choice-filters">
      <label>Поиск<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Название тайтла" /></label>
      <label>Формат<select value={category} onChange={event => setCategory(event.target.value)}><option value="">Все форматы</option>{[...new Set(films.map(film => film.category))].sort().map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Жанр<select value={genre} onChange={event => setGenre(event.target.value)}><option value="">Все жанры</option>{[...new Set(films.flatMap(film => catalogTokens(film.genre)))].sort().map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Время<select value={minutes} onChange={event => setMinutes(Number(event.target.value))}><option value={0}>Без лимита</option>{[90, 120, 180].map(value => <option key={value} value={value}>Полный метр до {value} мин</option>)}</select></label>
    </div>
    <p>Выбрано {ids.length} из {CHOICE_LIMITS.titles}. Фильтры помогают искать, но не меняют уже отмеченные тайтлы.</p>
    <div className="shared-choice-titles">{visible.slice(0, 40).map(film => {
      const reasons = choiceRuleReasons(film, rules);
      return <label key={film.id}>
        <input type="checkbox" checked={ids.includes(film.id)} disabled={busy || blocked || !ids.includes(film.id) && (ids.length >= CHOICE_LIMITS.titles || !!reasons.length)} onChange={() => setIds(current => current.includes(film.id) ? current.filter(id => id !== film.id) : [...current, film.id])} />
        <span>{film.title}<small>{film.year} · {film.category} · {film.duration} мин</small>{!!reasons.length && <small className="shared-choice-rule-reason">{reasons.join('; ')}</small>}</span>
      </label>;
    })}</div>
    <p>{visible.length > 40 ? 'Показаны первые 40 совпадений. Уточни поиск.' : !visible.length ? 'Совпадений нет.' : ''}</p>
    {!!ids.length && <details><summary>Вся выбранная подборка ({ids.length})</summary><ul>{ids.map(id => <li key={id}>{films.find(film => film.id === id)?.title ?? `Удалённый материал №${id}`} <button type="button" disabled={busy || blocked} onClick={() => setIds(current => current.filter(value => value !== id))}>Убрать</button></li>)}</ul></details>}
    <button className="primary-btn" disabled={busy || blocked || invalidSelection || !ids.length}>{busy ? 'Сохраняем…' : 'Сохранить подборку'}</button>
  </form>;
}
/** Keep the editor's original version: a poll must not silently authorize overwriting someone else's proposals. */
function RoomTitleEditor({ room, films, busy, save }: { room: ChoiceSnapshot; films: Film[]; busy: boolean; save: (ids: number[], version: number) => void }) {
  const [draft, setDraft] = useState(() => ({ ids: room.movieIds, version: room.version, serial: 0 }));
  const stale = draft.version !== room.version;
  return <>
    {stale && <p role="status">Состав или состояние обновились. Загрузи актуальную подборку перед сохранением; несохранённые правки будут сброшены.</p>}
    <button type="button" disabled={busy} onClick={() => setDraft(current => ({ ids: room.movieIds, version: room.version, serial: current.serial + 1 }))}>Загрузить актуальную подборку</button>
    <TitlePicker key={draft.serial} films={films} initialIds={draft.ids} rules={room.rules} busy={busy} blocked={stale} submit={ids => save(ids, draft.version)} />
  </>;
}

export function SharedChoiceEntry({ films, go }: { films: Film[]; go: (path: string) => void }) {
  const [createRules, setCreateRules] = useState<ChoiceRules>(DEFAULT_CHOICE_RULES);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [reference, setReference] = useState('');
  const [rooms, setRooms] = useState<ChoiceRoomList['rooms']>([]);
  useEffect(() => {
    const abort = new AbortController();
    void fetch(endpoint, { cache: 'no-store', signal: abort.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Не удалось загрузить общие выборы');
      if (!abort.signal.aborted) setRooms(body.rooms);
    }).catch(failure => { if (!abort.signal.aborted) setError((failure as Error).message); });
    return () => abort.abort();
  }, []);
  const lock = useRef(false), controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  return <section className="shared-choice-entry">
    <span className="eyebrow">ОБЩИЙ ВЫБОР / ПЕРВЫЙ РАУНД</span>
    <h2>Что посмотрим вместе?</h2>
    <p>Создай подборку, пригласи до семи друзей и узнай, что подходит каждому. Голоса сохраняются на сервере. После выбора можно собрать общую программу и подключить синхронизацию YouTube.</p>
    {!!rooms.length && <nav aria-label="Мои открытые общие выборы"><h3>Вернуться к общему выбору</h3>{rooms.map(room => <button key={room.id} className="outline-btn" onClick={() => go(sharedChoicePath(room.id))}>{room.id.slice(0, 8)} · {room.phase === 'setup' ? 'Подготовка' : room.phase === 'voting' ? 'Голосование' : 'Результат'}</button>)}</nav>}
    <details><summary>Создать общий выбор</summary><details><summary>Условия новой комнаты</summary><ChoiceRulesFields rules={createRules} films={films} change={setCreateRules} disabled={busy} /></details><TitlePicker films={films} rules={createRules} busy={busy} submit={async movieIds => {
      if (lock.current) return; lock.current = true; setBusy(true); setError('');
      const abort = new AbortController(); controller.current = abort;
      try {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', movieIds, rules: createRules }), signal: abort.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Не удалось создать общий выбор');
        go(sharedChoicePath(body.id));
      } catch (failure) { if (!abort.signal.aborted) setError((failure as Error).message); }
      finally { lock.current = false; if (!abort.signal.aborted) setBusy(false); }
    }} /></details>
    <form onSubmit={event => { event.preventDefault(); const id = sharedChoiceReference(reference, location.origin); if (id) go(sharedChoicePath(id)); else setError('Нужен код общего выбора или ссылка-приглашение этого сайта.'); }}>
      <label>Приглашение<input value={reference} onChange={event => setReference(event.target.value)} placeholder="Код или ссылка" /></label><button className="outline-btn">Открыть приглашение</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <p className="shared-choice-note">Ссылка действует 7 дней. Войти в подготовку может любой вошедший пользователь, получивший её. Не публикуй приглашение открыто. Индивидуальные ответы и отметки просмотра другим участникам не показываются. Просмотренное участвует только с твоего явного согласия на пересмотр.</p>
  </section>;
}

export function SharedCinemaChoice({ roomId, userId, films, go }: { roomId: string; userId: number; films: Film[]; go: (path: string) => void }) {
  const [room, setRoom] = useState<ChoiceSnapshot | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [status, setStatus] = useState(0), [busy, setBusy] = useState(false);
  const pollEnabled = useRef(true), pollEvery = useRef(4000);
  const pending = useRef(false), epoch = useRef(0), readController = useRef<AbortController | null>(null), writeController = useRef<AbortController | null>(null), alive = useRef(true);
  const refresh = useCallback(async () => {
    if (pending.current || !validChoiceId(roomId)) return;
    const revision = epoch.current;
    readController.current?.abort();
    const abort = new AbortController(); readController.current = abort;
    try {
      const response = await fetch(`${endpoint}?roomId=${roomId}`, { cache: 'no-store', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(6000)]) });
      const body = await response.json();
      if (!alive.current || abort.signal.aborted || revision !== epoch.current) return;
      setStatus(response.status);
      if (!response.ok) {
        if ([401, 403, 404, 410, 503].includes(response.status)) pollEnabled.current = false;
        setError(body.error || 'Не удалось обновить раунд'); return;
      }
      pollEvery.current = body.session ? 1000 : 4000;
      pollEnabled.current = body.phase !== 'closed';
      setRoom(body); setError('');
    } catch { if (!abort.signal.aborted && alive.current && revision === epoch.current) setError('Связь прервалась. Последний снимок сохранён; обнови перед действием.'); }
  }, [roomId]);
  useEffect(() => {
    alive.current = true;
    let timer: ReturnType<typeof setTimeout>, stopped = false;
    const tick = async () => { if (pollEnabled.current && document.visibilityState === 'visible') await refresh(); if (!stopped) timer = setTimeout(tick, pollEvery.current); };
    const resume = () => { if (document.visibilityState === 'visible') void refresh(); };
    void tick();
    window.addEventListener('focus', resume); document.addEventListener('visibilitychange', resume);
    return () => { stopped = true; alive.current = false; clearTimeout(timer); readController.current?.abort(); writeController.current?.abort(); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);
  const command = async (action: string, extra: Record<string, unknown> = {}) => {
    if (pending.current) return false;
    pending.current = true; epoch.current++; readController.current?.abort(); setBusy(true); setNotice('');
    const abort = new AbortController(); writeController.current = abort;
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]), body: JSON.stringify({ action, roomId, version: room?.version, round: room?.round, ...extra }) });
      const body = await response.json();
      if (!alive.current) return false;
      if (!response.ok) throw new Error(body.error || 'Действие не выполнено');
      if (body.left) { go('/watchroom'); return true; }
      pollEvery.current = body.session ? 1000 : 4000;
      pollEnabled.current = body.phase !== 'closed';
      setRoom(body); setStatus(200); setError('');
      if (action === 'programme') setNotice('Программа утверждена. Ведущий может подключить источник для первого тайтла.');
      if (action === 'reset') setNotice('Новая подготовка: все ответы прошлого раунда очищены.');
      if (action === 'rules') setNotice(body.ruleBlockers.length ? 'Условия сохранены. Замени отмеченные неподходящие тайтлы перед стартом.' : 'Общие условия сохранены.');
      if (action === 'nominate') setNotice('Выбранные тайтлы добавлены в общую подборку. Это ещё не голос — ответить нужно будет в раунде.');
      return true;
    } catch (failure) { if (!abort.signal.aborted && alive.current) setNotice((failure as Error).message); return false; }
    finally { pending.current = false; if (alive.current) { setBusy(false); void refresh(); } }
  };
  if (!validChoiceId(roomId)) return <section className="shared-choice"><h1>Неверное приглашение</h1><button onClick={() => go('/watchroom')}>В кинозал</button></section>;
  const host = room?.hostId === userId, closed = room?.phase === 'closed';
  const complete = room ? Object.keys(room.mine).length === room.movieIds.length : false;
  return <section className="shared-choice">
    <header><span className="eyebrow">ОБЩИЙ ВЫБОР / ПРОГРАММА / ПРОСМОТР</span><h1>История для всех.</h1><p>Каждый отвечает за себя. Выбор — только из единогласного пересечения.</p><p className="shared-choice-note">При участии учитываются твои отметки просмотра. Просмотренный тайтл допускается только с твоего согласия на пересмотр. Другим не показываем твою историю и индивидуальные ответы. Общий результат всё же позволяет делать косвенные выводы — это не анонимное голосование.</p><button className="outline-btn" onClick={() => go('/watchroom')}>В кинозал</button></header>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <div className="shared-choice-actions"><button className="outline-btn" disabled={busy} onClick={() => void refresh()}>Обновить</button>{status === 403 && !room && <button className="primary-btn" disabled={busy} onClick={() => void command('join')}>Присоединиться к общему выбору</button>}</div>
    {!room && !error && <p role="status">Загружаем раунд…</p>}
    {room && <>
      <aside className="shared-choice-summary"><h2>{closed ? 'Общий выбор закрыт' : room.phase === 'setup' ? '01 / Подготовка' : room.phase === 'voting' ? '02 / Личные ответы' : '03 / Ваш общий выбор'}</h2>
        <p>{room.members.map(member => `${member.name}${member.id === room.hostId ? ' · ведущий' : ''}`).join(' / ')}</p>
        <p>Участников {room.members.length}/{CHOICE_LIMITS.members} · раунд {room.round} · завершили ответы {room.completed}/{room.members.length}</p>
        <p className="shared-choice-note">Обновление в видимой вкладке: выбор — примерно раз в 4 секунды, сеанс — раз в секунду. Это не индикатор присутствия. Ссылка до {new Date(room.expiresAt).toLocaleDateString('ru-RU')}.</p>
      </aside>
      <SharedChoiceRules room={room} films={films} host={!!host} busy={busy || !!error} save={(rules, version) => void command('rules', { rules, version })} />
      {!closed && <>
        {room.phase === 'setup' && <div className="shared-choice-invite"><p>Пригласи друзей до начала: после старта состав участников и тайтлы фиксируются.</p><input aria-label="Ссылка-приглашение" readOnly value={sharedChoicePath(room.id)} onFocus={event => event.currentTarget.select()} /><button className="outline-btn" onClick={async () => {
          try { const copied = await copyText(`${location.origin}${sharedChoicePath(room.id)}`); if (!copied) throw new Error(); if (alive.current) setNotice('Приглашение скопировано'); }
          catch { if (alive.current) setNotice('Не удалось скопировать. Выдели ссылку и скопируй вручную.'); }
        }}>Скопировать приглашение</button></div>}
        {room.phase === 'setup' && host && <details className="shared-choice-host-editor"><summary>Изменить тайтлы</summary><RoomTitleEditor key={room.round} room={room} films={films} busy={busy || !!error} save={(movieIds, version) => void command('titles', { movieIds, version })} /></details>}
        {room.phase === 'setup' && <SharedChoiceWatchlist key={room.round} room={room} films={films} disabled={busy || !!error} nominate={async (movieIds, version) => { await command('nominate', { movieIds, version }); }} />}
        {room.phase === 'setup' && host && <button className="primary-btn" disabled={busy || !!error || room.members.length < 2 || !!room.ruleBlockers.length} onClick={() => void command('start')}>Зафиксировать состав и начать</button>}
        {room.phase === 'setup' && !host && <p>Ведущий запустит раунд, когда все присоединятся.</p>}
        <div className="shared-choice-ballots">{room.movieIds.map(id => {
          const film = films.find(item => item.id === id);
          const watched = room.watchedIds.includes(id);
          const rewatch = room.rewatchIds.includes(id);
          const accepted = room.mine[id] === true && (!watched || rewatch);
          return <article key={id}>
            {film && <MaterialCover film={film} preview={false} badges={false} />}
            <div><h3>{film?.title ?? `Материал №${id} недоступен`}</h3><p>{film ? `${film.year} · ${film.category} · ${film.genre}` : 'Попроси ведущего обновить подборку.'}</p>
            {watched && <p className="shared-choice-watched">Ты уже смотрел · видно только тебе{rewatch ? ' · пересмотр разрешён в этом раунде' : ''}</p>}
            {room.phase === 'voting' && watched && room.mine[id] === true && !rewatch && <p className="shared-choice-reconfirm" role="status">Отметка просмотра обновилась. Прежнее «Подходит» больше не допускает этот тайтл — подтверди пересмотр или откажись.</p>}
            {room.phase === 'voting' && <div className="shared-choice-actions">
              <button disabled={busy || !!error || room.ruleBlockers.some(blocker => blocker.movieId === id)} aria-pressed={accepted} onClick={() => void command('vote', { movieId: id, accept: true, allowRewatch: watched })}>{watched ? 'Согласен пересмотреть' : 'Подходит'}</button>
              <button disabled={busy || !!error} aria-pressed={room.mine[id] === false} onClick={() => void command('vote', { movieId: id, accept: false })}>Не подходит</button>
            </div>}</div>
          </article>;
        })}</div>
        {room.phase === 'voting' && <>
          <p>{complete ? 'Ты ответил на все тайтлы. До розыгрыша ответы можно менять.' : 'Ответь на каждый тайтл. Отсутствие ответа не считается согласием.'} Индивидуальные ответы видишь только ты. «Не подходит» отменяет и согласие на пересмотр; в новом раунде его нужно дать заново.</p>
          {room.eligibleIds && <p role="status">{room.eligibleIds.length ? `Подходит всем: ${room.eligibleIds.length}. Каждый из них имеет равный шанс.` : 'Общего пересечения нет. Обсудите ограничения и вернитесь к подготовке — случайной замены не будет.'}</p>}
          <aside className="shared-cinema-recovery" aria-label="Помощь с общим выбором">
            <h3>{room.ruleBlockers.length ? 'Подборка больше не соответствует условиям' : room.completed < room.members.length ? 'Ждём завершения ответов' : room.eligibleIds?.length === 0 ? 'Пока нет общего варианта' : 'Можно выбрать фильм или целую программу'}</h3>
            <p>{room.ruleBlockers.length ? 'Причины указаны в условиях комнаты. Ведущий может вернуться к подготовке и исправить подборку или условия.' : room.completed < room.members.length ? `Завершили ${room.completed} из ${room.members.length}. Пока каждый не ответит на всё, результат закрыт; пропуски не считаются согласием.` : room.eligibleIds?.length === 0 ? 'Ни один тайтл не получил согласие всех с учётом пересмотра. Кто что отклонил, не раскрываем. Можно изменить свой ответ; для других фильмов или условий ведущий возвращается к подготовке со сбросом ответов.' : 'Случайный выбор имеет равные шансы. Для программы ведущий задаёт порядок только среди единогласно допустимых тайтлов.'}</p>
            {!host && <p>Изменить подборку и условия может ведущий. Ничего не ослабляем автоматически.</p>}
          </aside>
          {host && !!room.eligibleIds?.length && <ProgrammeBuilder key={`${room.round}:${room.version}:${room.eligibleIds.join(',')}`} room={room} films={films} busy={busy || !!error} command={command} />}
          {host && <button className="primary-btn" disabled={busy || !!error || !room.eligibleIds?.length} onClick={() => void command('draw')}>Выбрать из общего пересечения</button>}
        </>}
        {room.phase === 'done' && room.winnerId && <div className="shared-choice-result" role="status"><span className="eyebrow">ПОДХОДИТ КАЖДОМУ УЧАСТНИКУ</span><h2>{films.find(film => film.id === room.winnerId)?.title ?? 'Выбранный материал недоступен'}</h2><p>{room.session?.selection === 'programme' ? 'Первый тайтл программы, которую ведущий составил из единогласно одобренных позиций. Это заданный порядок, не случайный розыгрыш.' : 'Выбран сервером один раз из тайтлов, которые все одобрили, включая явное согласие на пересмотр там, где он нужен.'} Доступность на видеосервисах не проверялась.</p>{films.some(film => film.id === room.winnerId) && <button className="primary-btn" onClick={() => go(`/movie/${room.winnerId}`)}>Открыть материал</button>}</div>}
        {room.phase === 'done' && room.session && <SharedCinemaSession key={`${room.round}:${room.session.index}`} room={room} films={films} host={!!host} busy={busy || !!error} healthy={!error} command={command} />}
        <footer className="shared-choice-controls">
          {host ? <>
            {room.phase !== 'setup' && <button disabled={busy} onClick={() => { if (confirm('Вернуться к подготовке? Все ответы и программа просмотра будут удалены.')) void command('reset'); }}>Новая подготовка · сбросить ответы</button>}
            <label>Передать роль ведущего<select value="" disabled={busy} onChange={event => { const id = Number(event.target.value); if (id && confirm('Передать этому участнику управление раундом?')) void command('transfer', { userId: id }); }}><option value="">Выбери участника</option>{room.members.filter(member => member.id !== userId).map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
            <button disabled={busy} onClick={() => { if (confirm('Закрыть общий выбор для всех участников?')) void command('close'); }}>Закрыть общий выбор</button>
          </> : <button disabled={busy} onClick={() => { if (confirm('Покинуть общий выбор? Раунд вернётся к подготовке, ответы всех участников будут очищены.')) void command('leave'); }}>Выйти из состава · сбросить раунд</button>}
        </footer>
      </>}
    </>}
  </section>;
}
