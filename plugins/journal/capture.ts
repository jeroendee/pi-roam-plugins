import type { Entry, Result } from './contract.ts';

const widget = '${widgets.commandButton("Add entry", "Journal: Add Entry")}';

export function insert(page: string | null, entry: Entry) {
  const {day, time, text} = entry;
  const source = page ?? `---\ntags: journal\ndate: "${day}"\n---\n\n${widget}\n`;
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(newline);
  const end = lines.indexOf('---', 1);
  const position = lines.indexOf(widget);
  if (lines[0] !== '---' || end < 1 || position <= end || lines.lastIndexOf(widget) !== position ||
      lines.slice(end + 1, position).some(line => line.trim())) return undefined;
  const before = lines.slice(0, position + 1).join(newline);
  const after = lines.slice(position + 1).join(newline);
  const block = ['', `### ${time}`, text.replace(/\r?\n/g, newline)];
  if (after && !after.startsWith(newline)) block.push('');
  return [before, ...block, after].join(newline);
}

type Connection = { url: string; token: string };
// Only retain submission keys and counts, never notes or credentials. A fresh
// submission may intentionally repeat the same text in the same minute.
const receipts = new Map<string, number>();
const inFlight = new Map<string, Promise<Result>>();

function copies(page: string | null, entry: Entry) {
  const source = (page ?? '').replaceAll('\r\n', '\n');
  const block = `\n### ${entry.time}\n${entry.text.replaceAll('\r\n', '\n')}`;
  let count = 0;
  let offset = source.indexOf(block);
  while (offset !== -1) {
    const end = offset + block.length;
    if (end === source.length || source.startsWith('\n\n', end) || source.slice(end) === '\n') count++;
    offset = source.indexOf(block, end);
  }
  return count;
}

export async function save(connection: Connection, entry: Entry, request = fetch): Promise<Result> {
  const key = JSON.stringify([connection.url, entry.day, entry.id]);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const task = submit(key, connection, entry, request).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}

async function submit(key: string, connection: Connection, entry: Entry, request = fetch): Promise<Result> {
  const {day, time, id, text} = entry;
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !/^[a-f0-9-]{36}$/.test(id) || !text.trim()) return 'format';
  const {url, token} = connection;
  if (typeof token !== 'string' || !token.trim() || typeof url !== 'string' || !URL.canParse(url)) return 'setup';
  const base = new URL(url);
  if (base.username || base.password || base.search || base.hash ||
      !(base.protocol === 'https:' || (base.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(base.hostname)))) return 'setup';
  base.pathname = `${base.pathname.replace(/\/$/, '')}/.fs/Journal/${day}.md`;
  const headers = {authorization: `Bearer ${token}`, 'X-Sync-Mode':'true'};
  const options = {signal: AbortSignal.timeout(12000), redirect: 'error' as const};
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const read = await request(base, {...options, headers});
      if (read.status === 401 || read.status === 403) return 'permission';
      if (read.status !== 200 && read.status !== 404) return 'retry';
      // SilverBullet 3.0.1 separates content revisions from typed response ETags.
      const etag = read.headers.get('x-silverbullet-revision') ?? read.headers.get('etag');
      if (read.ok && !etag?.match(/^"[!#-~]+"$/)) return 'format';
      const page = read.ok ? await read.text() : null;
      const body = insert(page, entry);
      if (body === undefined) return 'format';
      // A lost response may follow a successful write. Compare against the
      // pre-write count, even when newer entries now precede this one.
      const count = copies(page, entry);
      if (count > (receipts.get(key) ?? count)) return 'saved';
      receipts.set(key, count);
      if (receipts.size > 512) receipts.delete(receipts.keys().next().value!);
      const write = await request(base, {...options, method:'PUT', body, headers:{
        ...headers, 'Content-Type':'text/markdown; charset=utf-8',
        [read.ok ? 'If-Match' : 'If-None-Match']: read.ok ? etag! : '*',
      }});
      if (write.status === 412) {
        // This attempt definitely did not write. An identical concurrent
        // entry belongs to another submission, not this one.
        receipts.delete(key);
        continue;
      }
      if (write.status === 401 || write.status === 403) {
        receipts.delete(key);
        return 'permission';
      }
      return write.ok && write.headers.has('etag') ? 'saved' : 'retry';
    }
  } catch { /* Never send server details or credentials to the browser. */ }
  return 'retry';
}
