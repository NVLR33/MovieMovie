import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  authFormIssue,
  passwordBytes,
  authResponseMessage,
  authResponseHasUser,
} from '../../src/lib/auth-form';
import { mountTelegramLogin } from '../../src/lib/telegram-login-widget';

const fields = {
  email: 'viewer@example.test',
  username: 'Зритель',
  password: 'long-password',
};
test('login preserves legacy short passwords while registration requires eight characters', () => {
  assert.equal(authFormIssue('login', { ...fields, password: 'old' }), null);
  assert.equal(
    authFormIssue('register', { ...fields, password: 'old' })?.field,
    'password',
  );
  assert.equal(authFormIssue('register', fields), null);
  assert.equal(
    authFormIssue('login', { ...fields, password: '' })?.field,
    'password',
  );
});
test('password validation counts UTF8 bytes without trimming or truncation', () => {
  for (const password of ['a'.repeat(72), 'я'.repeat(36), '🎬'.repeat(18)]) {
    assert.equal(passwordBytes(password), 72);
    assert.equal(authFormIssue('register', { ...fields, password }), null);
    assert.equal(
      authFormIssue('login', { ...fields, password: password + ' ' })?.field,
      'password',
    );
    assert.equal(password.length <= 72, true);
  }
  assert.equal(passwordBytes(' я🎬 '), 8);
  assert.equal(
    authFormIssue('register', { ...fields, password: ' '.repeat(8) }),
    null,
  );
});
test('registration mirrors trimmed username and email bounds without weakening the server', () => {
  for (const username of ['ab', ' '.repeat(5), 'a'.repeat(25)])
    assert.equal(
      authFormIssue('register', { ...fields, username })?.field,
      'username',
    );
  for (const username of [' abc ', 'a'.repeat(24)])
    assert.equal(authFormIssue('register', { ...fields, username }), null);
  assert.equal(authFormIssue('login', { ...fields, username: '' }), null);
  for (const email of ['', ' '.repeat(10), 'x'.repeat(255), 'bad@address'])
    assert.equal(
      authFormIssue('register', { ...fields, email })?.field,
      'email',
    );
  assert.equal(
    authFormIssue('register', { ...fields, email: ' VIEWER@example.test ' }),
    null,
  );
});
test('authentication response helpers reject false success and limit rendered messages', () => {
  for (const data of [
    null,
    [],
    'user',
    {},
    { user: null },
    { user: { id: 0 } },
    { user: { id: '1' } },
    { user: { id: 1.5 } },
    { user: { id: Infinity } },
  ])
    assert.equal(authResponseHasUser(data), false);
  assert.equal(authResponseHasUser({ user: { id: 123 } }), true);
  for (const data of [
    undefined,
    {},
    { error: null },
    { error: {} },
    { error: ' ' },
  ])
    assert.equal(authResponseMessage(data, 'fallback'), 'fallback');
  assert.equal(
    authResponseMessage({ error: 'a'.repeat(1000) }, 'fallback').length,
    700,
  );
  assert.equal(authResponseMessage({ error: 'Ошибка' }, 'fallback'), 'Ошибка');
});

// Minimal DOM boundary: no third-party requests, widget signatures remain a server concern.
function widgetHost() {
  const attrs = new Map<string, string>();
  const script = {
    async: false,
    src: '',
    onload: null as null | (() => void),
    onerror: null as null | (() => void),
    setAttribute(key: string, value: string) {
      attrs.set(key, value);
    },
  };
  let child: unknown;
  let frame = false;
  const host = {
    ownerDocument: { createElement: () => script },
    replaceChildren: (...nodes: unknown[]) => {
      child = nodes[0];
    },
    contains: (node: unknown) => child === node,
    querySelector: () => (frame ? {} : null),
  };
  return {
    host: host as unknown as HTMLElement,
    script,
    attrs,
    iframe: () => {
      frame = true;
    },
    child: () => child,
  };
}
const callbacks = globalThis as typeof globalThis & {
  MovieGoTelegramAuth?: (data: unknown) => void;
};
test('Telegram mounts the genuine script, forwards untouched payload, cleans up and ignores stale callbacks', () => {
  const one = widgetHost(),
    two = widgetHost(),
    states: string[] = [],
    received: unknown[] = [];
  const cleanup = mountTelegramLogin(
    one.host,
    'RealBot',
    (data) => received.push(data),
    (state) => states.push(state),
  );
  const stale = callbacks.MovieGoTelegramAuth!;
  try {
    assert.equal(
      one.script.src,
      'https://telegram.org/js/telegram-widget.js?22',
    );
    assert.equal(one.attrs.get('data-telegram-login'), 'RealBot');
    assert.equal(one.attrs.get('data-onauth'), 'MovieGoTelegramAuth(user)');
    one.iframe();
    one.script.onload!();
    assert.deepEqual(states, ['ready']);
    const payload = { id: 123, hash: 'untrusted' };
    stale(payload);
    assert.equal(received[0], payload);
    const cleanupTwo = mountTelegramLogin(
      two.host,
      'RealBot',
      (data) => received.push(data),
      () => {},
    );
    try {
      cleanup();
      stale({ id: 456 });
      assert.equal(received.length, 1);
      assert.equal(typeof callbacks.MovieGoTelegramAuth, 'function');
      assert(two.child());
    } finally {
      cleanupTwo();
    }
    assert.equal(callbacks.MovieGoTelegramAuth, undefined);
    assert.equal(one.child(), undefined);
  } finally {
    cleanup();
  }
});
test('Telegram reports missing iframe, blocked script and timeout rather than a fake login button', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const failure of ['no-frame', 'error', 'timeout']) {
    const fixture = widgetHost(),
      states: string[] = [];
    const cleanup = mountTelegramLogin(
      fixture.host,
      'RealBot',
      () => {},
      (state) => states.push(state),
    );
    try {
      if (failure === 'no-frame') fixture.script.onload!();
      else if (failure === 'error') fixture.script.onerror!();
      else t.mock.timers.tick(8000);
      assert.deepEqual(states, ['failed']);
    } finally {
      cleanup();
    }
  }
  t.mock.timers.reset();
});
