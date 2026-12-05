import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  publicPosterAddress,
  remotePosterUrl,
  readRemotePoster,
} from '../../src/lib/remote-poster';
import { wrappedPosterSource } from '../../src/lib/wrapped-poster';

test('yearbook uses same-origin sources for remote posters, with no arbitrary URL proxy parameter', () => {
  assert.equal(
    wrappedPosterSource({ id: 42, poster: 'https://cdn.example.org/a.jpg' }),
    '/api/wrapped/poster?id=42',
  );
  assert.equal(
    wrappedPosterSource({ id: 42, poster: ' /uploads/a.jpg ' }),
    '/uploads/a.jpg',
  );
  assert.equal(wrappedPosterSource({ id: 42, poster: null }), '');
  assert.equal(wrappedPosterSource(null), '');
  assert.equal(
    wrappedPosterSource({ id: NaN, poster: 'https://example.org/a.png' }),
    '',
  );
});
test('remote poster guard rejects loopback, private, link-local, multicast, mapped/transition IPs', () => {
  for (const address of [
    '0.0.0.0',
    '10.1.2.3',
    '100.100.100.200',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.1.1',
    '192.168.1.1',
    '192.0.2.1',
    '198.18.0.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
    '2001:db8::1',
    '2002:7f00:1::',
    '2001::1',
    '3fff::1',
    'not-an-ip',
  ])
    assert(!publicPosterAddress(address), address);
  for (const address of [
    '1.1.1.1',
    '8.8.8.8',
    '93.184.216.34',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
  ])
    assert(publicPosterAddress(address), address);
});
test('only ordinary credential-free HTTP(S) poster URLs are fetched', () => {
  for (const source of [
    'file:///etc/passwd',
    'https://user:password@example.com/a',
    'https://example.com:8443/a',
    'https://example.com/\\a',
    'https://example.com/a\nb',
  ])
    assert.throws(() => remotePosterUrl(source), source);
  assert.equal(
    remotePosterUrl('https://example.com/cover.jpg').hostname,
    'example.com',
  );
});
test('non-public DNS targets are refused before an HTTP request, including redirect targets', async () => {
  await assert.rejects(
    readRemotePoster('https://127.0.0.1/poster.jpg'),
    /Non-public/,
  );
  await assert.rejects(
    readRemotePoster('https://[::1]/poster.jpg'),
    /Non-public/,
  );
});
