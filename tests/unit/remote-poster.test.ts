import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import dns from 'node:dns/promises';
import https from 'node:https';
import { PassThrough } from 'node:stream';
import { EventEmitter } from 'node:events';
import sharp from 'sharp';
import { readRemotePoster } from '../../src/lib/remote-poster';

test('poster transport pins validated DNS, strips metadata into a raster and rechecks every redirect', async () => {
  const png = await sharp({
    create: { width: 1200, height: 1800, channels: 3, background: '#e53935' },
  })
    .png()
    .toBuffer();
  let requests = 0,
    mode = 'image';
  const dnsMock = mock.method(dns, 'lookup', async (host: string) => [
    {
      address: host === 'private.test' ? '127.0.0.1' : '93.184.216.34',
      family: 4,
    },
  ]);
  const requestMock = mock.method(
    https,
    'request',
    (
      _url: URL,
      options: Record<string, unknown>,
      callback: (response: PassThrough) => void,
    ) => {
      requests++;
      assert.equal(options.agent, false);
      assert.equal(options.family, 4);
      (
        options.lookup as (
          _host: string,
          _options: object,
          cb: (error: unknown, address: string, family: number) => void,
        ) => void
      )('public.test', {}, (error, address, family) => {
        assert.equal(error, null);
        assert.equal(address, '93.184.216.34');
        assert.equal(family, 4);
      });
      assert(!('Cookie' in (options.headers as object)));
      assert(!('Authorization' in (options.headers as object)));
      const req = new EventEmitter() as EventEmitter & {
        end: () => void;
        destroy: (error?: Error) => void;
      };
      req.destroy = (error) => {
        if (error) req.emit('error', error);
        req.emit('close');
      };
      req.end = () =>
        queueMicrotask(() => {
          const response = Object.assign(new PassThrough(), {
            statusCode: mode === 'redirect' ? 302 : 200,
            headers:
              mode === 'redirect'
                ? { location: 'https://private.test/internal' }
                : {
                    'content-type': mode === 'html' ? 'text/html' : 'image/png',
                  },
          });
          response.on('close', () => req.emit('close'));
          callback(response);
          if (!response.destroyed)
            response.end(
              mode === 'html'
                ? Buffer.from('<html>bad</html>')
                : mode === 'svg'
                  ? Buffer.from(
                      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
                    )
                  : png,
            );
        });
      return req;
    },
  );
  try {
    const dimensions: { width: number; height: number }[] = [];
    const bytes = await readRemotePoster(
      'https://public.test/cover.png',
      0,
      (value) => {
        dimensions.push(value);
      },
    );
    assert.deepEqual(dimensions, [{ width: 1200, height: 1800 }]);
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'jpeg');
    assert.equal(metadata.width, 600);
    assert.equal(metadata.height, 900);
    mode = 'redirect';
    requests = 0;
    await assert.rejects(
      readRemotePoster('https://public.test/redirect'),
      /Non-public/,
    );
    assert.equal(
      requests,
      1,
      'Never connect to a redirect targeting localhost',
    );
    mode = 'svg';
    await assert.rejects(
      readRemotePoster('https://public.test/fake.png'),
      /Unsupported poster bytes/,
    );
    mode = 'html';
    await assert.rejects(
      readRemotePoster('https://public.test/cover'),
      /Invalid poster/,
    );
  } finally {
    requestMock.mock.restore();
    dnsMock.mock.restore();
  }
});
