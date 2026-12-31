import { execFile } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { isIPv4 } from 'node:net';
import { promisify } from 'node:util';
import DefuddleBundle from 'defuddle';
import { parseHTML } from 'linkedom/worker';

const Defuddle = DefuddleBundle as unknown as typeof import('defuddle').default;
export class Notice extends Error {}
export type Source = {title:string; text:string; context?:string; kind?:'transcript'|'video-description'};

// Pin one checked IPv4 address to the TLS request. Never pass a redirect to another host.
export function allowed(ip:string) {
  const [a,b,c] = ip.split('.').map(Number);
  return isIPv4(ip) && a > 0 && a < 224 && ![10,127].includes(a) &&
    !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || (b === 0 && [0,2].includes(c)) || (b === 88 && c === 99))) &&
    !(a === 198 && ([18,19].includes(b) || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

function publicUrl(raw:string) {
  const url = raw.length <= 4096 && URL.parse(raw);
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password ||
      url.hostname.includes(':') || /[\s\\]/.test(raw)) {
    throw new Notice('Use a public HTTPS link without credentials or a custom port.');
  }
  url.hash = '';
  return url;
}

async function download(url:URL, type:'text/html'|'application/json', signal:AbortSignal, hops=0):Promise<string> {
  const host = url.hostname;
  const resolver = new Resolver({timeout:2000, tries:1});
  const ip = isIPv4(host) ? host : (await resolver.resolve4(host)).find(allowed);
  if (!ip || !allowed(ip)) throw new Notice('Use a public HTTPS link that supports IPv4.');
  return new Promise((resolve,reject) => {
    const req = request(url, {
      agent:false, signal, family:4, lookup:(_,__,done) => done(null,ip,4),
      headers:{Accept:type, 'User-Agent':'Journal/0.2'},
    }, res => {
      res.on('error',reject);
      if (res.statusCode !== 200 || res.headers['content-type']?.split(';')[0].trim().toLowerCase() !== type) {
        res.destroy();
        const next = res.headers.location && URL.parse(res.headers.location,url);
        if (type === 'text/html' && hops < 3 && [301,302,303,307,308].includes(res.statusCode ?? 0) &&
            next && next.origin === url.origin && !next.username && !next.password) {
          resolve(download(next, type, signal, hops+1));
        } else reject(new Notice('Cannot read this source. Use a direct public link.'));
        return;
      }
      const chunks:Buffer[] = [];
      let size = 0;
      res.on('data',(chunk:Buffer) => {
        size += chunk.length;
        if (size > 2_000_000) res.destroy(new Notice('This source exceeds 2 MB.'));
        else chunks.push(chunk);
      });
      res.on('end',() => {
        try { resolve(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))); }
        catch { reject(new Notice('This source does not use UTF-8.')); }
      });
    });
    req.on('error',reject);
    req.end();
  });
}

export function article(html:string, url:URL):Source {
  const dom = parseHTML(html).document;
  Object.defineProperty(dom,'URL',{value:url.href});
  // Capture page-level evidence before the article reader changes the DOM.
  const clean = (value?:string|null) => value?.replace(/\s+/g,' ').trim().slice(0,600) ?? '';
  const meta = (key:string) => clean(dom.querySelector(`meta[property="${key}"],meta[name="${key}"]`)?.getAttribute('content'));
  const title = clean(dom.querySelector('title')?.textContent) || meta('og:title') || clean(dom.querySelector('h1')?.textContent);
  // Large collections can lose their page introduction during article extraction.
  const lead = dom.querySelector('h1 + p');
  const intro = lead && !lead.closest('article,aside,nav,footer,[hidden]')
    && !lead.querySelector('script,style,template,[hidden]') ? clean(lead.textContent) : '';
  const headings = [...dom.querySelectorAll('h1,h2')].slice(0,8).map(el => clean(el.textContent));
  const details = [intro,meta('description'),meta('og:description'),meta('twitter:description'),...headings]
    .filter(value => value && value !== title);
  const context = [...new Set([title,...details])].filter(Boolean).join('\n').slice(0,3000);
  let text = '';
  let extractedTitle = '';
  try {
    const result = new Defuddle(dom, {url:url.href, useAsync:false,
      fetch:async () => { throw new Error('Offline extraction'); },
    }).parse();
    extractedTitle = result.title?.trim();
    const {document} = parseHTML(`<html><body>${result.content}</body></html>`);
    text = [...document.querySelectorAll('p,li,blockquote')]
      .filter(el => !el.querySelector('p,li,blockquote'))
      .map(el => el.textContent?.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
  } catch { /* The page metadata can still describe a tool or collection. */ }
  if (text.length < 150 || text.length + context.length > 60_000) {
    const excerpt = text.length < 150 && text !== title ? text : '';
    const evidence = [context,excerpt].filter(Boolean).join('\n');
    if ((!details.length && !excerpt) || evidence.length < 24) {
      throw new Notice('Not enough public information to describe this page. You can save the link as is.');
    }
    return {title:title || extractedTitle || url.hostname, text:'', context:evidence};
  }
  return {title:extractedTitle || title || url.hostname, text, ...(details.length ? {context} : {})};
}

export function post(data:string, id:string):Source {
  const {url,html,author_name} = JSON.parse(data);
  if (typeof url !== 'string' || !url.endsWith(`/status/${id}`) || typeof html !== 'string') {
    throw new Notice('Cannot verify this X post.');
  }
  const {document} = parseHTML(`<html><body>${html}</body></html>`);
  const paragraph = document.querySelector('blockquote.twitter-tweet > p');
  paragraph?.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
  const text = paragraph?.textContent?.trim();
  if (!text || !text.replace(/https?:\/\/\S+/g,'').trim()) throw new Notice('This X post has no readable text.');
  return {title:typeof author_name === 'string' && author_name.trim() ? `X post by ${author_name}` : 'X post', text};
}

export function videoId(url:URL) {
  const host = url.hostname.replace(/^(www|m|music)\./,'');
  if (!['youtu.be','youtube.com','youtube-nocookie.com'].includes(host)) return null;
  const id = host === 'youtu.be' ? url.pathname.slice(1).replace(/\/$/,'')
    : url.pathname === '/watch' ? url.searchParams.get('v')
    : /^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  if (!id || !/^[\w-]{11}$/.test(id)) throw new Notice('Use a direct YouTube video link.');
  return id;
}

export function transcript(data:string) {
  const {events} = JSON.parse(data);
  if (!Array.isArray(events)) return '';
  const words:string[] = [];
  for (const event of events) {
    if (!Array.isArray(event?.segs)) continue;
    for (const seg of event.segs) if (typeof seg?.utf8 === 'string') words.push(seg.utf8);
    words.push(' ');
  }
  return words.join('').replace(/\s+/g,' ').trim();
}

// Bound a single model request. Do not present an excerpt as a complete video.
const maxTranscript = 180_000;
export function videoSource(title:string, text:string, description:unknown):Source {
  if (text && text.length <= maxTranscript) return {title,text,kind:'transcript'};
  if (typeof description === 'string' && description.trim().length >= 24) {
    return {title,text:'',kind:'video-description',context:`${title.slice(0,250)}\n${description.trim().slice(0,2700)}`};
  }
  if (text) throw new Notice('The transcript exceeds 180,000 characters. No usable video description is available.');
  throw new Notice('No readable Dutch or English captions are available for this video.');
}

async function video(id:string, signal:AbortSignal):Promise<Source> {
  // Ask for metadata only. Never pass the submitted URL, cookies or shell commands to yt-dlp.
  const {stdout} = await promisify(execFile)('yt-dlp',[
    '--ignore-config','--no-plugin-dirs','--no-cache-dir','--no-remote-components','--no-js-runtimes',
    '--use-extractors','youtube','--no-playlist','--simulate','--ignore-no-formats-error',
    '--socket-timeout','5','--retries','0','--extractor-retries','0',
    '--write-subs','--write-auto-subs','--sub-format','json3','--sub-langs','nl,en,nl-orig,en-orig',
    '--print','%(.{title,description,requested_subtitles})j','--',`https://www.youtube.com/watch?v=${id}`,
  ], {timeout:16000, killSignal:'SIGKILL', maxBuffer:256_000, encoding:'utf8',
    env:{PATH:process.env.PATH,HOME:'/nonexistent',LANG:'C.UTF-8'}});
  const {title,description,requested_subtitles:tracks} = JSON.parse(stdout);
  if (typeof title !== 'string' || !title.trim()) throw new Notice('Cannot read the video title.');
  let text = '';
  for (const language of ['nl-orig','en-orig','nl','en']) {
    const track = tracks?.[language];
    if (track?.ext !== 'json3' || typeof track.url !== 'string') continue;
    const url = URL.parse(track.url);
    if (!url || url.origin !== 'https://www.youtube.com' || url.pathname !== '/api/timedtext' ||
        url.username || url.password || url.searchParams.get('v') !== id) continue;
    try {
      text = transcript(await download(url,'application/json',signal));
      if (text) break;
    } catch { if (signal.aborted) break; }
  }
  return videoSource(title,text,description);
}

export async function source(raw:string):Promise<Source> {
  const url = publicUrl(raw);
  const videoKey = videoId(url);
  const isPost = /^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/.test(url.hostname);
  const signal = AbortSignal.timeout(videoKey ? 24000 : 12000);
  let result:Source;
  try {
    if (videoKey) result = await video(videoKey,signal);
    else if (isPost) {
      const id = /^\/(?:\w{1,15}|i\/web)\/status\/(\d{1,20})(?:\/(?:photo|video)\/\d+)?\/?$/.exec(url.pathname)?.[1];
      if (!id) throw new Notice('Use a direct link to a public X post.');
      const endpoint = new URL('https://publish.x.com/oembed?omit_script=true&hide_thread=true');
      endpoint.searchParams.set('url',`https://x.com/i/status/${id}`);
      result = post(await download(endpoint,'application/json',signal),id);
    } else result = article(await download(url,'text/html',signal),url);
  } catch (error) {
    if (signal.aborted) throw new Notice('Reading this source took too long. Try again.');
    if (isPost) throw new Notice('Cannot read this X post. Use a public post with text.');
    if (error instanceof Notice) throw error;
    if (videoKey) throw new Notice('Cannot access this public video. Check yt-dlp and caption availability.');
    throw new Notice('Cannot read this page. Use a direct public article link.');
  }
  if (!videoKey && result.text.length > 60_000) throw new Notice('This source exceeds 60,000 characters. Try a shorter source.');
  return {...result,title:result.title.replace(/\s+/g,' ').trim().slice(0,250)};
}
