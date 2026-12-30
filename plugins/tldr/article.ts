import { resolve4 } from 'node:dns/promises';
import { request } from 'node:https';
import { isIPv4 } from 'node:net';
import DefuddleBundle from 'defuddle';
const Defuddle = DefuddleBundle as unknown as typeof import('defuddle').default;
import { parseHTML } from 'linkedom/worker';

export class Notice extends Error {}

export function publicUrl(raw: string) {
  const url = URL.parse(raw);
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password ||
      url.hostname.includes(':') || raw.length > 4096) {
    throw new Notice('Use a public HTTPS URL without credentials or a custom port.');
  }
  url.hash = '';
  return url;
}

// IPv4 only. Pin the checked address for this connection, including after redirects.
export function allowed(ip: string) {
  const [a,b,c] = ip.split('.').map(Number);
  return isIPv4(ip) && a > 0 && a < 224 && ![10,127].includes(a) &&
    !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || (b === 0 && [0,2].includes(c)) || (b === 88 && c === 99))) &&
    !(a === 198 && ([18,19].includes(b) || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

async function download(url: URL, signal: AbortSignal, icon = false) {
  const host = url.hostname;
  const ip = isIPv4(host) ? host : (await resolve4(host)).find(allowed);
  if (!ip || !allowed(ip)) throw new Notice('This address is not public over IPv4.');
  return new Promise<{bytes: Buffer} | {location: string}>((resolve,reject) => {
    const req = request(url, {
      agent: false, signal, family: 4, lookup: (_,__,callback) => callback(null,ip,4),
      headers: { Accept: icon ? 'image/x-icon,image/png,image/vnd.microsoft.icon' : 'text/html', 'User-Agent': 'TLDR/0.1' },
    }, res => {
      const status = res.statusCode;
      if (status && [301,302,303,307,308].includes(status) && res.headers.location) {
        resolve({location: res.headers.location});
        res.destroy();
        return;
      }
      if (status !== 200 || !icon && !/^text\/html(?:;|$)/i.test(res.headers['content-type'] ?? '')) {
        reject(new Notice('No public HTML page found. Try another article.'));
        res.destroy();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('error', reject);
      res.on('data', chunk => {
        size += chunk.length;
        if (icon && size > 128 * 1024) res.destroy(new Notice('Icon too large.'));
        else if (size > 2_000_000) res.destroy(new Notice('This page exceeds 2 MB.'));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({bytes: Buffer.concat(chunks)}));
    });
    req.on('error', reject);
    req.end();
  });
}

export async function extract(html: string, url: URL) {
  const dom = parseHTML(html).document;
  Object.defineProperty(dom, 'URL', {value:url.href});
  const result = new Defuddle(dom, {url:url.href,
    useAsync: false, fetch: async () => { throw new Error('Offline extraction'); },
  }).parse();
  const {document} = parseHTML(`<html><body>${result.content}</body></html>`);
  const text = [...document.querySelectorAll('p,li,blockquote')]
    .filter(el => !el.querySelector('p,li,blockquote'))
    .map(el => el.textContent?.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
  if (text.length < 150) throw new Notice('Not enough readable text. Try an article without a sign-in screen.');
  return {title: result.title?.trim().slice(0,250) || url.hostname, source: url.href, text};
}

export async function article(raw: string) {
  let url = publicUrl(raw);
  const signal = AbortSignal.timeout(12000);
  for (let hop = 0; hop <= 4; hop++) {
    const page = await download(url,signal);
    if ('bytes' in page) return extract(page.bytes.toString('utf8'),url);
    url = publicUrl(new URL(page.location,url).href);
  }
  throw new Notice('Too many redirects. Use the direct link.');
}

// Only serve raster icons. Never forward the article path, cookies or referrer to an icon service.
export function iconData(bytes:Buffer) {
  const type = bytes.subarray(0,8).toString('hex') === '89504e470d0a1a0a' ? 'png'
    : bytes.subarray(0,4).toString('hex') === '00000100' ? 'x-icon' : null;
  return type ? `data:image/${type};base64,${bytes.toString('base64')}` : '';
}

export async function favicon(source:string) {
  try {
    const url = new URL('/favicon.ico',publicUrl(source));
    const response = await download(url,AbortSignal.timeout(4000),true);
    return 'bytes' in response ? iconData(response.bytes) : '';
  } catch { return ''; }
}
