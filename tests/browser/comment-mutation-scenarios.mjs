import assert from 'node:assert/strict';
import { waitForAppReady } from '../support/browser-audit-support.mjs';

// Called only by the marker/socket-guarded comments suite, using its disposable film/account.
export async function commentMutationScenarios({
  page,
  context,
  db,
  browser,
  base,
  movieId,
  user,
  stamp,
  audit,
  shots,
}) {
  audit.stage(
    'removal: cancellation, held request, shared lock, retained errors and focus',
  );
  const fixture = async (body, authorId = user.id, parentId = null) =>
    (
      await db.query(
        'insert into mg_comments(user_id,movie_id,body,parent_id)values($1,$2,$3,$4)returning id',
        [authorId, movieId, body, parentId],
      )
    ).rows[0].id;
  const own = await fixture('Свой комментарий для удаления');
  const child = await fixture('Ответ также будет удалён', user.id, own);
  const independent = await fixture('Отдельная ветка');
  await page.goto(`${base}/movie/${movieId}?discussion=1`);
  await waitForAppReady(page);
  const drawer = page.getByRole('dialog', { name: 'Комментарии', exact: true });
  const opener = page.locator('.detail-comments-button');
  const row = (id) => drawer.locator(`#comment-${id}`);
  const remove = (id) =>
    row(id).getByRole('button', { name: 'Удалить', exact: true });
  const composer = drawer.getByRole('textbox', {
    name: 'Текст отзыва',
    exact: true,
  });
  await drawer.waitFor();
  await composer.fill('Черновик не зависит от удаления');
  const posts = [];
  const track = (req) => {
    if (req.url().endsWith('/api/action') && req.method() === 'POST')
      posts.push(req.postDataJSON());
  };
  page.on('request', track);
  try {
    page.once('dialog', async (dialog) => {
      assert.equal(dialog.type(), 'confirm');
      assert.match(dialog.message(), /все ответы/);
      await dialog.dismiss();
    });
    await remove(own).click();
    assert.equal(posts.length, 0);
    assert.equal(await remove(own).isEnabled(), true);
    assert(await remove(own).evaluate(node => node === document.activeElement), 'Cancel confirmation retains the delete trigger focus');
    let release,
      entered,
      confirms = 0;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    const holdFailure = async (route) => {
      if (route.request().postDataJSON()?.action !== 'commentDelete')
        return route.continue();
      entered();
      await gate;
      await route.fulfill({
        status: 500,
        json: { error: 'Intentional delete failure' },
      });
    };
    const confirm = async (dialog) => {
      confirms++;
      await dialog.accept();
    };
    await context.route('**/api/action', holdFailure);
    page.on('dialog', confirm);
    try {
      await remove(own).focus();
      await remove(own).evaluate((button) => {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await started;
      assert.equal(confirms, 1);
      assert.equal(posts.length, 1);
      assert.equal(
        await row(own)
          .getByRole('button', { name: 'Изменить', exact: true })
          .isDisabled(),
        true,
      );
      assert.equal(
        await row(own)
          .getByRole('button', { name: 'Ответить', exact: true })
          .isDisabled(),
        true,
      );
      await row(own)
        .getByRole('status')
        .filter({ hasText: 'Удаляем комментарий вместе с ответами' })
        .waitFor();
      await page.keyboard.press('Escape');
      await opener.click();
      assert.equal(
        await row(own).locator('.comment-delete-btn').getAttribute('aria-busy'),
        'true',
      );
      assert.equal(
        await row(child).count(),
        1,
        'No optimistic cascade removal',
      );
      assert.equal(
        await composer.inputValue(),
        'Черновик не зависит от удаления',
      );
    } finally {
      release();
      page.off('dialog', confirm);
    }
    await row(own).getByRole('alert').waitFor();
    await context.unroute('**/api/action', holdFailure);
    await page.keyboard.press('Escape');
    await opener.click();
    await row(own).getByRole('alert').waitFor();
    assert.equal(await remove(own).isEnabled(), true);
    await row(own).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/delete-failure.png` });
    page.once('dialog', (dialog) => dialog.accept());
    await remove(own).focus();
    await page.keyboard.press('Enter');
    await row(own).waitFor({ state: 'detached' });
    assert(
      await composer.evaluate((node) => node === document.activeElement),
      'Removed focused row returns focus to composer',
    );
    assert.equal(
      await composer.inputValue(),
      'Черновик не зависит от удаления',
    );
    assert.equal(await row(child).count(), 0);
    assert.equal(
      (
        await db.query(
          'select count(*)::int n from mg_comments where id=any($1::int[])',
          [[own, child]],
        )
      ).rows[0].n,
      0,
    );

    // Moving focus elsewhere during deletion must win over recovery to the composer.
    let allowDelete, deleteEntered;
    const deleteGate = new Promise((resolve) => {
      allowDelete = resolve;
    });
    const deleteStarted = new Promise((resolve) => {
      deleteEntered = resolve;
    });
    const holdDelete = async (route) => {
      if (route.request().postDataJSON()?.action !== 'commentDelete')
        return route.continue();
      deleteEntered();
      await deleteGate;
      await route.continue();
    };
    await context.route('**/api/action', holdDelete);
    const close = drawer.getByRole('button', {
      name: 'Закрыть комментарии',
      exact: true,
    });
    try {
      page.once('dialog', (dialog) => dialog.accept());
      await remove(independent).click();
      await deleteStarted;
      await close.focus();
    } finally {
      allowDelete();
    }
    await row(independent).waitFor({ state: 'detached' });
    assert(
      await close.evaluate((node) => node === document.activeElement),
      'Delayed success does not steal focus from another control',
    );
    await context.unroute('**/api/action', holdDelete);

    audit.stage(
      'moderation: permissions, spoiler failure/retry and required deletion reason',
    );
    const authorContext = await browser.newContext();
    let author;
    try {
      const signup = await authorContext.request.post(`${base}/api/auth`, {
        data: {
          action: 'register',
          email: `comment-author-${stamp}@example.test`,
          username: `Author${stamp}`,
          password: 'isolated-comment-password',
        },
      });
      assert.equal(signup.status(), 200);
      author = (await signup.json()).user;
    } finally {
      await authorContext.close();
    }
    const target = await fixture('Чужой комментарий для модерации', author.id);
    const targetChild = await fixture(
      'Ответ в модерируемой ветке',
      user.id,
      target,
    );
    const denied = await context.request.post(`${base}/api/action`, {
      data: { action: 'commentSpoiler', commentId: target, spoiler: true },
    });
    assert.equal(
      denied.status(),
      403,
      'Ordinary authors do not gain moderation privileges',
    );
    const forbiddenDelete = await context.request.post(`${base}/api/action`, { data: { action: 'commentDelete', commentId: target, reason: 'Нет прав' } });
    assert.equal(forbiddenDelete.status(), 403, 'An unrelated viewer cannot delete another author’s comment');
    assert.equal((await db.query('select count(*)::int n from mg_comments where id=$1', [target])).rows[0].n, 1);
    await db.query("update mg_users set role='moderator' where id=$1", [
      user.id,
    ]);
    await page.reload();
    await waitForAppReady(page);
    await drawer.waitFor();
    const tag = () =>
      row(target).getByRole('button', {
        name: 'Отметить спойлер',
        exact: true,
      });
    assert.equal(
      await row(target)
        .getByRole('button', { name: 'Изменить', exact: true })
        .count(),
      0,
    );
    let releaseTag,
      tagEntered,
      tagWrites = 0;
    const tagGate = new Promise((resolve) => {
      releaseTag = resolve;
    });
    const tagStarted = new Promise((resolve) => {
      tagEntered = resolve;
    });
    const holdTag = async (route) => {
      if (route.request().postDataJSON()?.action !== 'commentSpoiler')
        return route.continue();
      tagWrites++;
      tagEntered();
      await tagGate;
      await route.fulfill({
        status: 500,
        json: { error: 'Intentional spoiler failure' },
      });
    };
    await context.route('**/api/action', holdTag);
    try {
      await tag().evaluate((button) => {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await tagStarted;
      assert.equal(tagWrites, 1);
      assert.equal(
        await remove(target).isDisabled(),
        true,
        'Delete and spoiler share a row lock',
      );
      await page.keyboard.press('Escape');
      await opener.click();
      await row(target)
        .getByRole('button', { name: 'Меняем отметку…', exact: true })
        .waitFor();
      assert.equal(
        await row(target)
          .getByText('Чужой комментарий для модерации', { exact: true })
          .count(),
        1,
      );
    } finally {
      releaseTag();
    }
    await row(target).getByRole('alert').waitFor();
    await context.unroute('**/api/action', holdTag);
    assert.equal(
      (await db.query('select spoiler from mg_comments where id=$1', [target]))
        .rows[0].spoiler,
      false,
    );
    const offline = (route) =>
      route.request().postDataJSON()?.action === 'commentSpoiler'
        ? route.abort('failed')
        : route.continue();
    await context.route('**/api/action', offline);
    await tag().click();
    await row(target).getByRole('alert').waitFor();
    assert.equal(await tag().isEnabled(), true);
    await context.unroute('**/api/action', offline);
    await tag().click();
    await row(target)
      .getByRole('button', { name: 'Снять тег спойлера', exact: true })
      .waitFor();
    assert.equal(
      await row(target)
        .getByText('Чужой комментарий для модерации', { exact: true })
        .count(),
      0,
    );
    assert.equal(
      (await db.query('select spoiler from mg_comments where id=$1', [target]))
        .rows[0].spoiler,
      true,
    );
    await row(target)
      .getByRole('button', { name: 'Снять тег спойлера', exact: true })
      .click();
    await tag().waitFor();
    assert.equal(
      await row(target)
        .getByText('Чужой комментарий для модерации', { exact: true })
        .count(),
      1,
    );

    const deletesBefore = posts.filter(
      (post) => post.action === 'commentDelete',
    ).length;
    const cancelReason = async (dialog) => {
      if (dialog.type() === 'confirm') await dialog.accept();
      else {
        assert.match(dialog.message(), /обязательно/);
        await dialog.dismiss();
      }
    };
    page.on('dialog', cancelReason);
    try {
      await remove(target).click();
    } finally {
      page.off('dialog', cancelReason);
    }
    assert.equal(
      posts.filter((post) => post.action === 'commentDelete').length,
      deletesBefore,
    );
    assert(await remove(target).evaluate(node => node === document.activeElement), 'Cancel reason retains the delete trigger focus');
    const blankReason = async (dialog) =>
      dialog.accept(dialog.type() === 'prompt' ? '   ' : undefined);
    page.on('dialog', blankReason);
    try {
      await remove(target).click();
    } finally {
      page.off('dialog', blankReason);
    }
    await row(target)
      .getByRole('alert')
      .filter({ hasText: 'Укажи причину' })
      .waitFor();
    assert.equal(
      posts.filter((post) => post.action === 'commentDelete').length,
      deletesBefore,
    );
    assert.equal(await remove(target).isEnabled(), true);

    // A successful moderator deletion while closed must not reopen the drawer or steal focus.
    let releaseFinal, finalEntered;
    const finalGate = new Promise((resolve) => {
      releaseFinal = resolve;
    });
    const finalStarted = new Promise((resolve) => {
      finalEntered = resolve;
    });
    const finalRefresh = page.waitForResponse(
      (response) =>
        response.url().includes('/api/data') && response.status() === 200,
    );
    const finalResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/action') &&
        response.request().postDataJSON()?.action === 'commentDelete',
    );
    const holdFinal = async (route) => {
      if (route.request().postDataJSON()?.action !== 'commentDelete')
        return route.continue();
      finalEntered();
      await finalGate;
      await route.continue();
    };
    const giveReason = (dialog) =>
      dialog.accept(
        dialog.type() === 'prompt'
          ? '  Нарушение правил обсуждения  '
          : undefined,
      );
    await context.route('**/api/action', holdFinal);
    page.on('dialog', giveReason);
    try {
      await remove(target).click();
      await finalStarted;
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'detached' });
    } finally {
      releaseFinal();
      page.off('dialog', giveReason);
    }
    await finalResponse;
    await context.unroute('**/api/action', holdFinal);
    // Wait for the shared data refresh, rather than for a closed DOM row.
    await finalRefresh;
    assert.equal(await drawer.count(), 0);
    assert(await opener.evaluate((node) => node === document.activeElement));
    assert.equal(
      posts.filter((post) => post.action === 'commentDelete').at(-1).reason,
      'Нарушение правил обсуждения',
    );
    assert.equal(
      (
        await db.query(
          'select count(*)::int n from mg_comments where id=any($1::int[])',
          [[target, targetChild]],
        )
      ).rows[0].n,
      0,
    );
    await opener.click();
    assert.equal(await row(target).count(), 0);
    await page.keyboard.press('Escape');
  } finally {
    page.off('request', track);
    await context.unroute('**/api/action');
    await db.query("update mg_users set role='visitor' where id=$1", [user.id]);
  }
}
