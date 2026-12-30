export type Link = {start:number; raw:string; url:string};
export type PreviewBlock = {original:Link; inserted:string; replaced:string};

// Consume a Markdown label and destination as one candidate. Never include
// prose after the closing parenthesis in a network request.
export function links(text:string) {
  const result:Link[] = [];
  const pattern = /(\[[^\[\]\n]*\]\(<?|<)?https?:\/\/[^\s<>"`\[\]\\]+/gi;
  for (let match; (match = pattern.exec(text));) {
    const start = match.index;
    const prefix = match[1] ?? '';
    const destination = match[0].slice(prefix.length);
    let depth = 0;
    let end = 0;
    for (const char of destination) {
      if (char === '(') depth++;
      if (char === ')' && depth-- === 0) break;
      end += char.length;
    }
    const suffix = prefix.endsWith('<') ? (prefix === '<' ? '>' : '>)') : prefix ? ')' : '';
    let url = destination.slice(0,end);
    if (!prefix) url = url.replace(/[.,;:!?…’”]+$/u,'');
    const at = start + prefix.length + url.length;
    if (!text.startsWith(suffix,at) || !URL.canParse(url)) continue;
    pattern.lastIndex = at + suffix.length;
    result.push({start,raw:text.slice(start,pattern.lastIndex),url});
  }
  return result;
}

// Source and model text are untrusted in a programmable Markdown editor.
function plain(value:string) {
  return value.replace(/\s+/gu,' ').trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/[&<>\[\]`{}$\\*_!~#|]/g,c => `&#${c.charCodeAt(0)};`);
}

export function preview(text:string, original:Link, title:string, summary:string):PreviewBlock {
  const {start,raw,url} = original;
  const href = new URL(url).href.replace(/[(){}$]/g,c=>`%${c.charCodeAt(0).toString(16)}`);
  const label = raw.match(/^\[([^\]]+)\]\(/)?.[1];
  const heading = plain(title) || plain(new URL(url).hostname);
  const link = `[${label && label !== heading ? label + ' — ' : ''}${heading}](${href})`;
  // Keep the rest of the paragraph (including punctuation) with the link.
  const tail = text.slice(start+raw.length).split(/\n[ \t]*\n/,1)[0] ?? '';
  const inserted = `${link}${tail}\n\n> ${plain(summary)}`;
  return {original,inserted,replaced:raw+tail};
}

export function replace(text:string, link:Link, value:string) {
  return text.slice(0,link.start)+value+text.slice(link.start+link.raw.length);
}
