import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectTrailerPreview, TRAILER_PREVIEW_START_TIMEOUT } from '../../src/lib/trailer-preview-playback';
import { trailerSource } from '../../src/lib/trailers';

function fixture() {
  const events = new EventTarget();
  const sent: { type: string; origin: string }[] = [];
  const sender = {
    postMessage(value: string, origin: string) {
      sent.push({ type: JSON.parse(value).type, origin });
    },
  };
  const frame = Object.assign(new EventTarget(), { contentWindow: sender });
  const visibility: boolean[] = [];
  let stopped = 0;
  const cleanup = connectTrailerPreview(
    frame as unknown as HTMLIFrameElement,
    trailerSource('https://rutube.ru/video/abcdef/')!,
    value => visibility.push(value),
    () => stopped++,
    events as unknown as Window,
  );
  const message = (payload: unknown, origin = 'https://rutube.ru', source: unknown = sender) => {
    const event = new Event('message');
    Object.assign(event, { data: payload, origin, source });
    events.dispatchEvent(event);
  };
  const state = (state: string) => message(JSON.stringify({ type: 'player:changeState', data: { state } }));
  return { frame, sent, visibility, cleanup, message, state, stopped: () => stopped };
}

test('Rutube load/ready mutes before play and never exposes a paused/loading player', () => {
  const f = fixture();
  try {
    assert.deepEqual(f.visibility, [false]);
    f.frame.dispatchEvent(new Event('load'));
    assert.deepEqual(f.sent, [
      { type: 'player:mute', origin: 'https://rutube.ru' },
      { type: 'player:play', origin: 'https://rutube.ru' },
    ]);
    f.message(JSON.stringify({ type: 'player:ready' }));
    assert.deepEqual(f.sent.map(x => x.type), ['player:mute', 'player:play', 'player:mute', 'player:play']);
    assert(!f.visibility.includes(true), 'iframe load/ready is not playback');
    f.state('paused');
    assert.equal(f.stopped(), 0);
    f.state('playing');
    assert.equal(f.visibility.at(-1), true);
    f.state('pause');
    assert.equal(f.visibility.at(-1), false);
    assert.equal(f.stopped(), 1);
  } finally { f.cleanup(); }
});

test('only messages from the exact Rutube iframe and origin are accepted', () => {
  const f = fixture();
  try {
    const ready = { type: 'player:ready' };
    const playing = { type: 'player:changeState', data: { state: 'playing' } };
    f.message(ready, 'https://rutube.ru.evil.test');
    f.message(ready, 'https://rutube.ru', {});
    f.message(playing, 'https://rutube.ru', null);
    f.message('{broken');
    f.message(null);
    f.message('x'.repeat(8193));
    assert.equal(f.sent.length, 0);
    assert.deepEqual(f.visibility, [false]);
    f.message(ready);
    f.message(playing);
    assert.equal(f.sent.length, 2);
    assert.equal(f.visibility.at(-1), true);
  } finally { f.cleanup(); }
});

test('silent/blocked embeds are removed at the deadline, including repeated buffering', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  try {
    f.message({ type: 'player:ready' });
    t.mock.timers.tick(TRAILER_PREVIEW_START_TIMEOUT - 1);
    f.state('buffering');
    assert.equal(f.stopped(), 0);
    t.mock.timers.tick(1);
    assert.equal(f.stopped(), 1);
    f.state('playing');
    assert(!f.visibility.includes(true), 'late playback cannot revive an expired preview');
  } finally { f.cleanup(); }
});

test('playing cancels startup deadline; a later stall hides media and has a new bounded wait', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  try {
    f.state('playing');
    t.mock.timers.tick(TRAILER_PREVIEW_START_TIMEOUT * 2);
    assert.equal(f.stopped(), 0);
    f.state('buffering');
    assert.equal(f.visibility.at(-1), false);
    t.mock.timers.tick(1000);
    f.state('playing');
    assert.equal(f.visibility.at(-1), true);
    t.mock.timers.tick(TRAILER_PREVIEW_START_TIMEOUT);
    assert.equal(f.stopped(), 0);
    f.state('buffering');
    t.mock.timers.tick(TRAILER_PREVIEW_START_TIMEOUT);
    assert.equal(f.stopped(), 1);
  } finally { f.cleanup(); }
});

test('cleanup cancels the timeout, removes listeners and pauses only the matching iframe', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  f.cleanup();
  assert.deepEqual(f.sent, [{ type: 'player:pause', origin: 'https://rutube.ru' }]);
  f.message({ type: 'player:ready' });
  f.state('playing');
  f.frame.dispatchEvent(new Event('load'));
  t.mock.timers.tick(TRAILER_PREVIEW_START_TIMEOUT * 2);
  assert.equal(f.sent.length, 1);
  assert.equal(f.stopped(), 0);
  assert.deepEqual(f.visibility, [false]);
});

for (const type of ['player:error', 'player:playComplete']) {
  test(`${type} restores poster immediately`, () => {
    const f = fixture();
    try {
      f.state('playing');
      f.message({ type });
      assert.equal(f.visibility.at(-1), false);
      assert.equal(f.stopped(), 1);
    } finally { f.cleanup(); }
  });
}

test('direct media stays muted and hidden until playing; cleanup stops media', async () => {
  const video = Object.assign(new EventTarget(), {
    muted: false,
    paused: false,
    play: () => Promise.resolve(),
    pause() { this.paused = true; },
  });
  const visibility: boolean[] = [];
  let stopped = 0;
  const cleanup = connectTrailerPreview(
    video as unknown as HTMLVideoElement,
    trailerSource('https://cdn.example.test/trailer.mp4')!,
    value => visibility.push(value),
    () => stopped++,
    new EventTarget() as unknown as Window,
  );
  try {
    assert(video.muted);
    assert.deepEqual(visibility, [false]);
    video.dispatchEvent(new Event('playing'));
    assert.equal(visibility.at(-1), true);
    video.dispatchEvent(new Event('waiting'));
    assert.equal(visibility.at(-1), false);
    video.dispatchEvent(new Event('error'));
    assert.equal(stopped, 1);
  } finally { cleanup(); }
  assert(video.paused);
});

test('rejected direct media autoplay restores poster without an unhandled rejection', async () => {
  const video = Object.assign(new EventTarget(), {
    play: () => Promise.reject(new Error('Autoplay denied')),
    pause: () => {},
  });
  let stopped = 0;
  const cleanup = connectTrailerPreview(video as unknown as HTMLVideoElement,
    trailerSource('https://cdn.example.test/trailer.webm')!, () => {}, () => stopped++,
    new EventTarget() as unknown as Window);
  try {
    await Promise.resolve();
    assert.equal(stopped, 1);
  } finally { cleanup(); }
});

test('Rutube native autoplay can follow an initial stopped state', () => {
  const f = fixture();
  try {
    f.state('stopped');
    f.message({ type: 'player:init' });
    assert.equal(f.stopped(), 0);
    assert.deepEqual(f.sent.map(x => x.type), ['player:mute', 'player:play']);
    f.state('playing');
    assert.equal(f.visibility.at(-1), true);
    f.state('stopped');
    assert.equal(f.stopped(), 1);
  } finally { f.cleanup(); }
});

test('advancing native playback time is accepted without changeState, not a fixed/invalid timestamp', () => {
  const f = fixture();
  try {
    for (const time of [undefined, '3', -1, NaN, 0, 0])
      f.message({ type: 'player:currentTime', data: { time } });
    assert(!f.visibility.includes(true));
    f.message({ type: 'player:currentTime', data: { time: 0.4 } });
    assert.equal(f.visibility.at(-1), true);
  } finally { f.cleanup(); }
});

test('YouTube handshake requests mute before play, verifies exact iframe/origin, and ignores late events', () => {
  const events = new EventTarget(), sent: {event: string; func?: string; args?: unknown[]}[] = [], visibility: boolean[] = [];
  let stopped = 0;
  const sender = { postMessage(data: string, origin: string) { assert.equal(origin, 'https://www.youtube-nocookie.com'); sent.push(JSON.parse(data)); } };
  const frame = Object.assign(new EventTarget(), { contentWindow: sender });
  const cleanup = connectTrailerPreview(frame as unknown as HTMLIFrameElement, trailerSource('https://youtu.be/dQw4w9WgXcQ')!, value => visibility.push(value), () => stopped++, events as unknown as Window);
  const message = (data: unknown, origin = 'https://www.youtube-nocookie.com', source: unknown = sender) => {
    const event = Object.assign(new Event('message'), { data: JSON.stringify(data), origin, source }); events.dispatchEvent(event);
  };
  try {
    const funcs = sent.filter(item => item.event === 'command').map(item => item.func);
    assert(funcs.indexOf('mute') < funcs.indexOf('playVideo')); assert.deepEqual(visibility, [false]);
    message({event:'onReady'}); assert(!visibility.includes(true), 'Ready is not playback');
    message({event:'onStateChange',info:1}, 'https://www.youtube-nocookie.com.evil.test');
    message({event:'onStateChange',info:1}, undefined, {}); assert(!visibility.includes(true));
    message({event:'onStateChange',info:1}); assert.equal(visibility.at(-1), true);
    message({event:'onStateChange',info:2}); assert.equal(stopped, 1);
    message({event:'onStateChange',info:1}); assert.equal(visibility.at(-1), false);
  } finally { cleanup(); }
  assert.equal(sent.at(-1)?.func, 'pauseVideo');
});

test('YouTube advancing media time is evidence; a fixed timestamp or load alone is not', () => {
  const events = new EventTarget(), visibility: boolean[] = [];
  const sender = { postMessage() {} }, frame = Object.assign(new EventTarget(), { contentWindow: sender });
  const cleanup = connectTrailerPreview(frame as unknown as HTMLIFrameElement, trailerSource('https://youtu.be/dQw4w9WgXcQ')!, value => visibility.push(value), () => {}, events as unknown as Window);
  const time = (currentTime: number) => events.dispatchEvent(Object.assign(new Event('message'), { origin: 'https://www.youtube-nocookie.com', source: sender, data: { event:'infoDelivery', info: {currentTime} } }));
  try {
    frame.dispatchEvent(new Event('load')); time(1); time(1); assert(!visibility.includes(true));
    time(1.5); assert.equal(visibility.at(-1), true);
  } finally { cleanup(); }
});

test('VK API is lazy, muted before play, pending until playback; cleanup unsubscribes and destroys', async () => {
  const { vkPreviewFixture } = await import('./fixtures/trailer-vk-fixture');
  const f = vkPreviewFixture(); const visibility: boolean[] = []; let stopped = 0;
  const cleanup = connectTrailerPreview(new EventTarget() as HTMLIFrameElement, trailerSource('https://vk.com/video1_2')!, value => visibility.push(value), () => stopped++, new EventTarget() as unknown as Window, async () => f.api);
  try {
    await Promise.resolve(); assert.deepEqual(visibility, [false]);
    f.emit('inited'); assert.deepEqual(f.calls.slice(0,2), ['mute','play']); assert(!visibility.includes(true));
    f.emit('started'); assert.equal(visibility.at(-1), true);
    f.emit('paused'); assert.equal(stopped, 1); f.emit('resumed'); assert.equal(visibility.at(-1), false);
  } finally { cleanup(); }
  assert.deepEqual(f.calls.slice(-2), ['pause','destroy']); assert.equal(f.listeners.size, 0);
});

test('VK cannot initialize after its hover was cancelled', async () => {
  let resolve!: (api: import('../../src/lib/trailer-vk-api').VkPreviewAPI) => void, created = false;
  const waiting = new Promise<import('../../src/lib/trailer-vk-api').VkPreviewAPI>(done => { resolve = done; });
  const cleanup = connectTrailerPreview(new EventTarget() as HTMLIFrameElement, trailerSource('https://vk.com/video1_2')!, () => {}, () => {}, new EventTarget() as unknown as Window, () => waiting);
  cleanup(); resolve({ VideoPlayer: () => { created = true; throw new Error('Must not initialize'); } });
  await Promise.resolve(); assert.equal(created, false);
});

test('direct media already playing before subscription becomes visible on actual time progress', () => {
  const video = Object.assign(new EventTarget(), {
    muted: false, defaultMuted: false, currentTime: 2, paused: false, ended: false,
    play: async () => {}, pause: () => {},
  });
  const visibility: boolean[] = [];
  const cleanup = connectTrailerPreview(video as unknown as HTMLVideoElement, {kind:'video',url:'https://media.example.test/cached.mp4'}, value => visibility.push(value), () => {}, new EventTarget() as unknown as Window);
  try {
    video.dispatchEvent(new Event('timeupdate'));
    video.dispatchEvent(new Event('timeupdate'));
    assert.deepEqual(visibility, [false], 'A fixed timestamp is not evidence');
    video.currentTime = 2.5; video.dispatchEvent(new Event('timeupdate'));
    assert.equal(visibility.at(-1), true, 'Progress works even if playing fired before subscription');
    video.paused = true; video.dispatchEvent(new Event('waiting'));
    video.currentTime = 3; video.dispatchEvent(new Event('timeupdate'));
    assert.equal(visibility.at(-1), false, 'A paused seek must not expose the video');
  } finally { cleanup(); }
});

test('native MP4 initial pause does not cancel startup before its first playing event', () => {
  const video = Object.assign(new EventTarget(), { muted:false,defaultMuted:false,paused:true,readyState:0,play:async()=>{},pause:()=>{} });
  const visibility: boolean[] = []; let stopped = 0;
  const cleanup = connectTrailerPreview(video as unknown as HTMLVideoElement, {kind:'video',url:'https://media.example.test/start.mp4'}, value=>visibility.push(value), ()=>stopped++, new EventTarget() as unknown as Window);
  try {
    video.dispatchEvent(new Event('pause'));
    assert.equal(stopped,0); assert.equal(visibility.at(-1),false);
    video.paused=false; video.readyState=4; video.dispatchEvent(new Event('playing'));
    assert.equal(visibility.at(-1),true);
    video.paused=true; video.dispatchEvent(new Event('pause'));
    assert.equal(stopped,1,'A pause AFTER actual playback still restores the poster');
  } finally { cleanup(); }
});

test('native MP4 buffered network stall is not a playback stall', () => {
  const video = Object.assign(new EventTarget(), { muted:false,defaultMuted:false,paused:false,readyState:4,play:async()=>{},pause:()=>{} });
  const visibility: boolean[] = []; let stopped = 0;
  const cleanup = connectTrailerPreview(video as unknown as HTMLVideoElement, {kind:'video',url:'https://media.example.test/buffered.mp4'}, value=>visibility.push(value), ()=>stopped++, new EventTarget() as unknown as Window);
  try {
    video.dispatchEvent(new Event('playing')); video.dispatchEvent(new Event('stalled'));
    assert.equal(visibility.at(-1),true,'Network stalled with buffered frames must not hide the playing video');
    assert.equal(stopped,0);
    video.readyState=2; video.dispatchEvent(new Event('stalled'));
    assert.equal(visibility.at(-1),false,'A depleted buffer must still fall back to the poster');
    video.readyState=4; video.dispatchEvent(new Event('playing'));
    assert.equal(visibility.at(-1),true);
    video.dispatchEvent(new Event('waiting'));
    assert.equal(visibility.at(-1),false,'Actual waiting remains a playback stall even with old readyState');
  } finally { cleanup(); }
});
