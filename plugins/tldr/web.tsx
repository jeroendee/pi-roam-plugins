import { tldr } from './plugin.ts';
import { defineFacet, Translations, PI_WORKSPACE } from '@earendil-works/pi-roam/v1';
import { appView, plugin, usePageSlot, useWorkspace, homePath, ShapesIcon, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { app, Reader, type Saved } from './contract.ts';
import css from './reader.module.css';

import { ModelChoiceOrNull } from '@earendil-works/pi-roam/v1/sessions';
import { ModelPicker, useSessionModels } from '@earendil-works/pi-roam/v1/web/providers';

const choice = plugin('jeroendee.tldr').pageSlot<ModelChoiceOrNull>('model', {
  initial:null, stored:{version:1,schema:ModelChoiceOrNull},
});
const words = {title:'TL;DR'};
const messages = tldr.messages({en:words,de:words});
const glyph: PixelGlyph = {columns:5,cells:[
  [0,0,'blue'],[0,1,'blue'],[0,2,'blue'],[0,3,'blue'],[0,4,'blue'],
  [2,0,'cyan'],[2,1,'cyan'],[2,2,'cyan'],[2,3,'cyan'],[4,0,'coral'],[4,1,'coral'],
]};
function Tile({onTile}: HomeTileProps) {
  const me = useMe();
  const owner = me?.kind === 'person' && me.owner;
  useLayoutEffect(() => {
    onTile(owner ? {title:words.title,glyph,path:homePath([],app)} : null);
  },[owner,onTile]);
  return null;
}

const date = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
function Page() {
  const hold = useHeld(Reader,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const {run} = useAction(held);
  const {overlap} = useAction(held);
  const [url,setUrl] = useState('');
  const pi = useWorkspace(PI_WORKSPACE,['info']);
  const global = pi.kind === 'ready' ? pi.held.data.info.workspace : undefined;
  const offered = useSessionModels(global,'new');
  const models = offered.kind === 'ready' ? offered.rows : undefined;
  const [model,setModel] = usePageSlot(choice);
  const valid = model && models?.some(row => row.provider === model.provider && row.models.some(m => m.model === model.model));
  const [language,setLanguage] = useState<'English'|'Dutch'>('English');
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState<Saved>();
  const [items,setItems] = useState<Saved[]>([]);
  const [more,setMore] = useState(false);
  const [loading,setLoading] = useState(false);
  const [historyError,setHistoryError] = useState(false);
  const [before,setBefore] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const content = useRef<HTMLElement>(null);
  const history = held?.plain.history;
  useEffect(() => {
    if (!history) return;
    let current = true;
    setLoading(true);
    setHistoryError(false);
    void overlap(ctx => history({before},ctx)).then(answer => {
      if (!current) return;
      setLoading(false);
      if (answer.kind !== 'done') {setHistoryError(true); return;}
      setItems(previous => {
        const existing = new Set(previous.map(item => item.id));
        const fresh = answer.value.items.filter(item => !existing.has(item.id));
        return before ? [...previous,...fresh] : [...previous,...fresh].sort((a,b) => b.id.localeCompare(a.id));
      });
      setMore(answer.value.more);
    });
    return () => {current = false;};
  },[history,overlap,before,refresh]);
  const [status,setStatus] = useState('');
  function clear() { setResult(undefined); setStatus(''); }
  function show(item?:Saved) {
    setExpanded(false);
    setStatus('');
    setResult(item);
    setUrl(item?.source ?? '');
    content.current?.scrollTo(0,0);
  }
  async function submit() {
    if (!held || busy || !model || !valid) return;
    clear(); setBusy(true);
    try {
      const answer = await run(ctx => held.plain.read({url:url.trim(),model,language},ctx));
      if (answer.kind !== 'done') setStatus('No response from the server. Try again.');
      else {
        const {result:saved,error} = answer.value;
        if (saved) {
          show(saved);
          if (!error) setItems(previous => [saved,...previous.filter(item => item.id !== saved.id)]);
        }
        setStatus(error);
      }
    } catch { setStatus('Cannot connect to the server.'); }
    finally { setBusy(false); }
  }
  async function copy(r: Saved) {
    try {
      await navigator.clipboard.writeText([r.title,r.summary,...r.points.map(p => `• ${p}`),r.source].filter(Boolean).join('\n'));
      setStatus('Copied.');
    } catch { setStatus('Copy failed. Select the text manually.'); }
  }
  return <div className={css.shell}>
    <aside className={css.sidebar} aria-label="Summary history">
      <div className={css.bar}>
        <h2>History</h2>
        <button className={css.toggle} aria-expanded={expanded} aria-controls="history-list"
          onClick={() => setExpanded(!expanded)}>History {expanded ? '▴' : '▾'}</button>
        <button className={css.new} disabled={busy} onClick={() => show()}>+ New summary</button>
      </div>
      <div id="history-list" className={`${css.list} ${expanded ? css.expanded : ''}`}>
        {items.map(item => <button key={item.id} className={css.item} disabled={busy}
          aria-current={item.id === result?.id ? 'true' : undefined} onClick={() => show(item)}>
          <span>{new URL(item.source).hostname} · {item.language}</span>
          <strong>{item.title}</strong>
          <time dateTime={new Date(item.created).toISOString()}>{date.format(item.created)}</time>
        </button>)}
        {loading ? <p>Loading history…</p> : historyError ? <p>Could not load history. <button onClick={() => setRefresh(n => n+1)}>Retry</button></p> :
          more ? <button className={css.new} onClick={() => setBefore(items[items.length-1].id)}>Load older summaries</button> :
          held && !items.length ? <p>Your summaries will appear here.</p> : null}
      </div>
    </aside>
    <main ref={content} className={css.page}><div className={css.column}>
    <h1>TL;DR</h1>
    {!result && <form onSubmit={e => {e.preventDefault(); void submit();}}>
      <label htmlFor="article-url">Public article URL</label>
      <div className={css.row}>
        <input id="article-url" type="url" placeholder="https://…" required value={url} disabled={busy}
          onChange={e => {clear(); setUrl(e.target.value);}} />
        <button className={css.action} disabled={!held || busy || !valid || !url.trim()}>{busy ? 'Summarizing…' : 'Summarize'}</button>
      </div>
      <fieldset disabled={busy} className={css.settings}>
        <div><span>Model</span>
          <ModelPicker models={models} value={model} addProvidersAt={global}
            onChange={busy ? undefined : next => {clear(); setModel(next);}} />
        </div>
        <label>Summary language
          <select value={language} onChange={e => {clear();setLanguage(e.target.value === 'Dutch' ? 'Dutch' : 'English');}}>
            <option>English</option><option>Dutch</option>
          </select>
        </label>
      </fieldset>
      <p>{offered.kind === 'failed' || offered.kind === 'unavailable' ? 'Cannot load Pi Roam models.' :
        !models ? 'Loading models…' : !models.some(row => row.models.length) ? 'Add a model provider in Pi Roam.' :
        !valid ? 'Choose an available model to summarize this article.' :
        'Pi Roam sends the article to the selected model, archives the private session and saves the summary in History.'}</p>
    </form>}
    <div role="status" style={{minHeight:24}}>{hold.kind === 'failed' || hold.kind === 'unavailable' ? 'Reader unavailable. Only the owner can use TL;DR.' : busy ? 'The Pi Roam agent is reading the article…' : status}</div>
    {result && <article>
      <a href={result.source} target="_blank" rel="noreferrer">{new URL(result.source).hostname} · Open original ↗</a>
      <h2>{result.title}</h2>
      <p className={css.meta}>{date.format(result.created)} · {result.language} · {result.model}</p>
      <h3>Summary</h3>
      <p>{result.summary}</p>
      <h3>Key takeaways</h3>
      <ul>{result.points.map((p,i) => <li key={i}>{p}</li>)}</ul>
      <button className={css.action} onClick={() => void copy(result)}>Copy with source</button>
      <button className={css.again} onClick={() => {setLanguage(result.language);clear();}}>Use this URL again</button>
    </article>}
  </div></main></div>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  appView(self,{id:app,title:messages.message('title'),icon:ShapesIcon,component:Page});
  homePart(self,{slot:'tile',part:tldr.id('tile'),component:Tile});
});
