import { tldr } from './plugin.ts';
import { defineFacet, oneOf, Translations, PI_WORKSPACE } from '@earendil-works/pi-roam/v1';
import { appView, plugin, usePageSlot, useWorkspace, homePath, ShapesIcon, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { app, Reader, type LanguageChoice, type Saved } from './contract.ts';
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
const day = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'});
const time = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'});
const themeNames = ['System','Light','Dark'] as const;
const themeChoice = plugin('jeroendee.tldr').pageSlot<typeof themeNames[number]>('theme', {
  initial:'System', stored:{version:1,schema:oneOf(...themeNames)},
});
const paths = {
  System:'M2 4H22V17H2ZM12 17V21M8 21H16',
  Light:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  Dark:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  language:'M2 5h12M8 2v3M4 8q2 5 8 8M12 5Q10 14 2 17M12 22l5-13 5 13m-8-4h6',
  down:'M6 9l6 6 6-6',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
  trash:'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
  panel:'M3 4H21V20H3ZM9 4V20', plus:'M12 5V19M5 12H19',
  spark:'M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 2v6m-3-3h6',
  layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
function SourceMark({source,icons}:{source:string;icons:Map<string,string>}) {
  const icon = icons.get(new URL(source).origin);
  const [failed,setFailed] = useState('');
  if (icon && icon !== failed) return <img className={css.mark} alt="" src={icon} onError={() => setFailed(icon)} />;
  const host = new URL(source).hostname.replace(/^www\./,'');
  return <span aria-hidden="true" className={css.mark} style={{backgroundColor:`hsl(${host.charCodeAt(0)*37%360} 42% 40%)`}}>{host[0].toUpperCase()}</span>;
}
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
  const [language,setLanguage] = useState<LanguageChoice>('Auto');
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState<Saved>();
  const [icons,setIcons] = useState(new Map<string,string>());
  const fetchIcon = held?.plain.favicon;
  const {overlap:loadIcon} = useAction(held);
  const dialog = useRef<HTMLDialogElement>(null);
  const [target,setTarget] = useState<Saved>();
  const [removing,setRemoving] = useState(false);
  const [removeError,setRemoveError] = useState(false);
  const [items,setItems] = useState<Saved[]>([]);
  // Resolve each site once, including summaries saved before the persistent cache existed.
  const fetching = useRef(new Set<string>());
  useEffect(() => {
    if (!fetchIcon) return;
    for (const item of items) {
      if (fetching.current.size >= 3) break;
      const origin = new URL(item.source).origin;
      if (icons.has(origin) || fetching.current.has(origin)) continue;
      fetching.current.add(origin);
      void loadIcon(ctx => fetchIcon({id:item.id},ctx)).then(
        answer => answer.kind === 'done' ? answer.value : '', () => '',
      ).then(data => {
        fetching.current.delete(origin);
        setIcons(previous => new Map(previous).set(origin,data));
      });
    }
  },[items,fetchIcon,icons,loadIcon]);
  const [more,setMore] = useState(false);
  const [loading,setLoading] = useState(false);
  const [historyError,setHistoryError] = useState(false);
  const [before,setBefore] = useState('');
  const [refresh,setRefresh] = useState(0);
  const [theme,setTheme] = usePageSlot(themeChoice);
  const [collapsed,setCollapsed] = useState(false);
  const [narrow,setNarrow] = useState(false);
  const [drawer,setDrawer] = useState(false);
  const expanded = narrow ? drawer : !collapsed;
  const shell = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const node = shell.current!;
    const observer = new ResizeObserver(() => {
      const small = node.clientWidth <= 720;
      setNarrow(small);
      if (!small) setDrawer(false);
    });
    observer.observe(node);
    return () => observer.disconnect();
  },[]);
  function closeDrawer() {
    setDrawer(false);
    toggle.current?.focus();
  }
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
  const [copyStatus,setCopyStatus] = useState('');
  const [status,setStatus] = useState('');
  function clear() { setResult(undefined); setStatus(''); }
  function show(item?:Saved) {
    if (drawer) closeDrawer();
    setStatus('');
    setCopyStatus('');
    if (!item) setLanguage('Auto');
    setResult(item);
    setUrl(item?.source ?? '');
    content.current?.scrollTo(0,0);
  }
  async function remove() {
    if (!held || !target || removing) return;
    setRemoving(true);
    setRemoveError(false);
    try {
      const answer = await run(ctx => held.plain.remove({id:target.id},ctx));
      if (answer.kind !== 'done') {setRemoveError(true); return;}
      setItems(previous => previous.filter(item => item.id !== target.id));
      const origin = new URL(target.source).origin;
      if (!items.some(item => item.id !== target.id && new URL(item.source).origin === origin)) {
        setIcons(previous => {const next = new Map(previous); next.delete(origin); return next;});
      }
      if (result?.id === target.id) show();
      if (more && items.length === 1) setBefore(target.id);
      dialog.current?.close();
      toggle.current?.focus();
    } catch { setRemoveError(true); }
    finally { setRemoving(false); }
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
      setCopyStatus('Copied.');
    } catch { setCopyStatus('Copy failed. Select the text manually.'); }
  }
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate()-1);
  const toggleLabel = expanded ? 'Hide history' : 'Show history';
  return <div ref={shell} className={css.shell} data-theme={theme} data-narrow={narrow}
    onKeyDown={e => { if (drawer && !dialog.current?.open && e.key === 'Escape') { e.stopPropagation(); closeDrawer(); } }}>
    <header className={css.bar}>
      <button ref={toggle} aria-label={toggleLabel} title={toggleLabel} aria-expanded={expanded} aria-controls="history-list"
        onClick={() => narrow ? setDrawer(!drawer) : setCollapsed(!collapsed)}><Icon name="panel" /></button>
      <div className={css.brand}>
        <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3 5H22L19 9H1ZM3 11H17L14 15H1ZM3 17H12L9 21H1Z"/></svg>TL;DR
      </div>
      <div className={css.themes} role="group" aria-label="Color theme">
        {themeNames.map(name => <button key={name} title={name} aria-label={name} aria-pressed={theme === name}
          onClick={() => setTheme(name)}><Icon name={name}/><span>{name}</span></button>)}
      </div>
      <button className={css.action} aria-label="New summary" title="New summary" disabled={busy}
        onClick={() => show()}><Icon name="plus"/><span>New summary</span></button>
    </header>
    <div className={css.body}>
    {drawer && <div className={css.shade} onClick={closeDrawer} />}
    <aside id="history-list" className={css.sidebar} aria-label="Summary history" hidden={!expanded}>
        {items.map((item,i) => {
          const group = day.format(item.created);
          return <Fragment key={item.id}>
            {(!i || day.format(items[i-1].created) !== group) && <h2>{group === day.format(today) ? 'Today' : group === day.format(yesterday) ? 'Yesterday' : group}</h2>}
            <div className={css.historyRow}>
            <button className={css.item} disabled={busy} title={item.title}
              aria-current={item.id === result?.id ? 'true' : undefined} onClick={() => show(item)}>
              <SourceMark icons={icons} source={item.source}/>
              <span className={css.entry}><strong>{item.title}</strong>
                <small>{new URL(item.source).hostname} · <time dateTime={new Date(item.created).toISOString()}>{time.format(item.created)}</time> · {item.language}</small>
              </span>
            </button>
            <button className={css.trash} aria-label={`Delete from history: ${item.title}`} title="Delete from history"
              disabled={busy || loading || !held} onClick={() => {
                setTarget(item); setRemoveError(false); dialog.current?.showModal();
              }}><Icon name="trash"/></button>
            </div>
          </Fragment>;
        })}
        {loading ? <p>Loading history…</p> : historyError ? <p>Could not load history. <button onClick={() => setRefresh(n => n+1)}>Retry</button></p> :
          more ? <button className={css.link} onClick={() => setBefore(items[items.length-1].id)}>Load older summaries</button> :
          held && !items.length ? <p>Your summaries will appear here.</p> : null}
    </aside>
    <main inert={drawer} ref={content} className={css.page}><div className={css.column}>

    {!result && <form onSubmit={e => {e.preventDefault(); void submit();}}>
      <h1>New summary</h1>
      <div className={css.composer}>
        <label htmlFor="article-url">Public article URL</label>
        <div className={css.row}>
          <input id="article-url" type="url" placeholder="https://…" required value={url} disabled={busy}
            onChange={e => {clear(); setUrl(e.target.value);}} />
          <button className={css.action} disabled={!held || busy || !valid || !url.trim()}>{busy ? 'Summarizing…' : 'Summarize'}</button>
        </div>
        <fieldset disabled={busy} className={css.settings}>
          <div><span><Icon name="spark" /><span>Model<span className={css.reasoning}> and thinking level</span></span></span>
            <ModelPicker models={models} value={model} addProvidersAt={global}
              onChange={next => {if (!busy) {clear(); setModel(next);}}} />
          </div>
          <label><span><Icon name="language" />Summary language</span>
            <select value={language} onChange={e => {clear();setLanguage(e.target.value as LanguageChoice);}}>
              <option value="Auto">Auto (article language)</option><option>English</option><option>Dutch</option>
            </select>
            <Icon name="down" />
          </label>
        </fieldset>
      </div>
      <p><Icon name="info" /><span>{offered.kind === 'failed' || offered.kind === 'unavailable' ? 'Cannot load Pi Roam models.' :
        !models ? 'Loading models…' : !models.some(row => row.models.length) ? 'Add a model provider in Pi Roam.' :
        !valid ? 'Choose an available model to summarize this article.' :
        'Your model receives the article. Pi Roam saves the summary in History and archives the private session.'}</span></p>
    </form>}
    <div role="status" className={css.status}>{hold.kind === 'failed' || hold.kind === 'unavailable' ? 'Reader unavailable. Only the owner can use TL;DR.' : busy ? 'The Pi Roam agent is reading the article…' : status}</div>
    {result && <article>
      <div className={css.meta}>
        <SourceMark icons={icons} source={result.source}/><strong>{new URL(result.source).hostname}</strong>
        <time dateTime={new Date(result.created).toISOString()}>{date.format(result.created)}</time>
        <a href={result.source} target="_blank" rel="noreferrer">Open original</a>
      </div>
      <h1>{result.title}</h1>
      <p>{result.summary}</p>
      <h2><Icon name="spark"/>Key takeaways</h2>
      <ol>{result.points.map((p,i) => <li key={i}>{p}</li>)}</ol>
      <footer className={css.meta}>
        <span className={css.model}><Icon name="layers"/>{result.model} · {result.language}</span>
        <button className={css.link} onClick={() => void copy(result)}>Copy with source</button>
        <button className={css.link} onClick={() => {setLanguage('Auto');clear();content.current?.scrollTo(0,0);}}>Use this URL again</button>
      </footer>
      <div role="status" className={css.feedback}>{copyStatus}</div>
    </article>}
  </div></main></div>
    <dialog ref={dialog} className={css.confirm} aria-labelledby="delete-heading" aria-describedby="delete-target delete-detail"
      onCancel={e => { if (removing) e.preventDefault(); }} onClose={() => setTarget(undefined)}>
      <h2 id="delete-heading">Delete from history?</h2>
      <p id="delete-target" className={css.target}>{target?.title}
        {target && <small>{new URL(target.source).hostname} · {new Date(target.created).toLocaleString('en-GB')} · {target.language}</small>}
      </p>
      <p id="delete-detail">You cannot undo this. The archived Pi Roam session will remain.</p>
      {removeError && <p role="alert">Could not delete the summary. Try again.</p>}
      <div>
        <button disabled={removing} onClick={() => dialog.current?.close()}>Cancel</button>
        <button disabled={removing || !held} onClick={() => void remove()}>{removing ? 'Deleting…' : 'Delete'}</button>
      </div>
    </dialog>
  </div>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  appView(self,{id:app,title:messages.message('title'),icon:ShapesIcon,component:Page});
  homePart(self,{slot:'tile',part:tldr.id('tile'),component:Tile});
});
