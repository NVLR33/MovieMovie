import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCommentMutationStore } from '../../src/lib/comment-mutations';

const request = () => ({
  payload: { action: 'commentDelete', commentId: 1, reason: '' },
  success: 'Удалено',
});

test('mutation snapshots are immutable, observable and local to their discussion', async () => {
  const store = createCommentMutationStore(),
    other = createCommentMutationStore();
  const initial = store.getSnapshot();
  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications++;
  });
  await store.run('1:1', 'delete', request, async () => true);
  assert.deepEqual(initial, {});
  assert.deepEqual(other.getSnapshot(), {});
  assert.deepEqual(store.getSnapshot()['1:1'], { pending: null, error: '' });
  assert.equal(notifications, 2);
  unsubscribe();
  await store.run('1:1', 'delete', request, async () => true);
  assert.equal(notifications, 2);
});

test('the synchronous lock excludes duplicate and cross-kind requests before confirmation/render', async () => {
  const store = createCommentMutationStore();
  let finish!: (value: boolean) => void,
    prepares = 0,
    writes = 0;
  const action = () => {
    writes++;
    return new Promise<boolean>((resolve) => {
      finish = resolve;
    });
  };
  const first = store.run(
    '1:1',
    'delete',
    () => {
      prepares++;
      return request();
    },
    action,
  );
  assert.equal(store.getSnapshot()['1:1'].pending, 'delete');
  assert.equal(
    await store.run(
      '1:1',
      'delete',
      () => {
        prepares++;
        return request();
      },
      action,
    ),
    false,
  );
  assert.equal(
    await store.run(
      '1:1',
      'spoiler',
      () => {
        prepares++;
        return request();
      },
      action,
    ),
    false,
  );
  assert.equal(prepares, 1);
  assert.equal(writes, 1);
  finish(true);
  assert.equal(await first, true);
  assert.equal(store.getSnapshot()['1:1'].pending, null);
});

test('different comments and identities do not share an in-flight lock', async () => {
  const store = createCommentMutationStore();
  let finish!: (value: boolean) => void;
  const first = store.run(
    '1:1',
    'delete',
    request,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  assert.equal(
    await store.run('1:2', 'spoiler', request, async () => true),
    true,
  );
  assert.equal(
    await store.run('2:1', 'delete', request, async () => true),
    true,
  );
  finish(true);
  await first;
});

test('cancelled confirmation/reason and validation errors never call the API or keep a lock', async () => {
  const store = createCommentMutationStore();
  let writes = 0;
  const action = async () => {
    writes++;
    return true;
  };
  assert.equal(await store.run('1:1', 'delete', () => null, action), false);
  assert.deepEqual(store.getSnapshot()['1:1'], { pending: null, error: '' });
  assert.equal(
    await store.run(
      '1:1',
      'delete',
      () => ({ error: 'Укажи причину' }),
      action,
    ),
    false,
  );
  assert.deepEqual(store.getSnapshot()['1:1'], {
    pending: null,
    error: 'Укажи причину',
  });
  assert.equal(writes, 0);
});

test('unconfirmed delete and spoiler errors unlock and require deliberate retry', async () => {
  for (const kind of ['delete', 'spoiler', 'reaction'] as const) {
    const store = createCommentMutationStore();
    let writes = 0;
    assert.equal(
      await store.run('1:1', kind, request, async () => {
        writes++;
        return false;
      }),
      false,
    );
    assert.equal(store.getSnapshot()['1:1'].pending, null);
    assert.match(store.getSnapshot()['1:1'].error, /Не удалось подтвердить/);
    assert.match(store.getSnapshot()['1:1'].error, /Проверь/);
    assert.equal(writes, 1);
    assert.equal(
      await store.run('1:1', kind, request, async () => {
        writes++;
        return true;
      }),
      true,
    );
    assert.equal(store.getSnapshot()['1:1'].error, '');
    assert.equal(writes, 2);
  }
});

test('thrown actions and preparation exceptions are handled without wedging pending', async () => {
  const store = createCommentMutationStore();
  assert.equal(
    await store.run('1:1', 'delete', request, async () => {
      throw Error('offline');
    }),
    false,
  );
  assert.equal(store.getSnapshot()['1:1'].pending, null);
  assert.match(store.getSnapshot()['1:1'].error, /Ошибка соединения/);
  assert.equal(
    await store.run(
      '1:1',
      'delete',
      () => {
        throw Error('dialog failed');
      },
      async () => true,
    ),
    false,
  );
  assert.equal(store.getSnapshot()['1:1'].pending, null);
  assert.equal(
    await store.run('1:1', 'delete', request, async () => true),
    true,
  );
});
