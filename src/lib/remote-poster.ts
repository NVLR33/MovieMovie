import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import sharp from 'sharp';
import { MAX_IMAGE_BYTES, validImageBytes } from './image-storage';

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['192.88.99.0', 24],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked.addSubnet(network, prefix, 'ipv4');
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const denied6 = new BlockList();
for (const [network, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const)
  denied6.addSubnet(network, prefix, 'ipv6');
export function publicPosterAddress(address: string): boolean {
  const family = isIP(address);
  return family === 4
    ? !blocked.check(address, 'ipv4')
    : family === 6 &&
        global6.check(address, 'ipv6') &&
        !denied6.check(address, 'ipv6');
}
export function remotePosterUrl(source: string): URL {
  const url = new URL(source);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) ||
    url.username ||
    url.password ||
    source.length > 4096 ||
    /[\u0000-\u0020\\]/.test(source)
  )
    throw new Error('Unsupported poster URL');
  return url;
}
const MAX_BYTES = MAX_IMAGE_BYTES;
/** Catalog URLs only. DNS is checked and pinned for every hop; never forward cookies or follow unchecked redirects. */
export async function readRemotePoster(
  source: string,
  redirects = 0,
  onDimensions?: (dimensions: { width: number; height: number }) => void,
): Promise<Buffer> {
  const url = remotePosterUrl(source);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  let dnsTimer: ReturnType<typeof setTimeout> | undefined;
  const addresses = await Promise.race([
    lookup(host, { all: true }),
    new Promise<never>((_resolve, reject) => {
      dnsTimer = setTimeout(
        () => reject(new Error('Poster DNS timeout')),
        3000,
      );
    }),
  ]).finally(() => clearTimeout(dnsTimer));
  if (
    !addresses.length ||
    addresses.some(({ address }) => !publicPosterAddress(address))
  )
    throw new Error('Non-public poster host');
  const address = addresses[0];
  const result = await new Promise<{ location?: string; bytes?: Buffer }>(
    (resolve, reject) => {
      const timer = setTimeout(
        () => req.destroy(new Error('Poster timeout')),
        8000,
      );
      const req = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
        url,
        {
          method: 'GET',
          agent: false,
          family: address.family,
          lookup: (_host, _options, callback) =>
            callback(null, address.address, address.family),
          headers: {
            Accept: 'image/avif,image/webp,image/png,image/jpeg',
            'User-Agent': 'MovieMovie-Poster/1.0',
          },
        },
        (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode || 0)) {
            const location = res.headers.location;
            res.destroy();
            resolve({ location });
            return;
          }
          if (
            res.statusCode !== 200 ||
            !/^image\/(jpeg|png|webp|avif)(?:;|$)/i.test(
              res.headers['content-type'] || '',
            ) ||
            Number(res.headers['content-length'] || 0) > MAX_BYTES
          ) {
            res.destroy();
            reject(new Error('Invalid poster response'));
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          res.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_BYTES) res.destroy(new Error('Poster too large'));
            else chunks.push(chunk);
          });
          res.on('end', () => resolve({ bytes: Buffer.concat(chunks) }));
          res.on('error', reject);
        },
      );
      req.on('error', reject);
      req.on('close', () => clearTimeout(timer));
      req.end();
    },
  );
  if (result.location) {
    if (redirects >= 2) throw new Error('Too many poster redirects');
    return readRemotePoster(
      new URL(result.location, url).href,
      redirects + 1,
      onDimensions,
    );
  }
  if (!result.bytes?.length) throw new Error('Empty poster');
  const bytes = result.bytes;
  const avif =
    bytes.length >= 16 &&
    bytes.toString('ascii', 4, 8) === 'ftyp' &&
    bytes.subarray(8, 64).includes(Buffer.from('avif'));
  if (
    !['image/jpeg', 'image/png', 'image/webp'].some((type) =>
      validImageBytes(bytes, type),
    ) &&
    !avif
  )
    throw new Error('Unsupported poster bytes');
  // Decode with a pixel cap and return a small, metadata-free raster, never upstream HTML/SVG.
  const decoder = sharp(result.bytes, {
    limitInputPixels: 20_000_000,
    animated: false,
  });
  const metadata = await decoder.metadata();
  const image = await decoder
    .resize({
      width: 600,
      height: 900,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 88 })
    .toBuffer();
  if (metadata.width && metadata.height)
    onDimensions?.({ width: metadata.width, height: metadata.height });
  return image;
}
