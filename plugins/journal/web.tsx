import { defineFacet, PI_WORKSPACE, oneOf, Translations } from '@earendil-works/pi-roam/v1';
import { appView, thingPage, useLinks, useWorkspace, useThings, homePath, plugin, usePageSlot, DraftIcon, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Summaries } from './summaries.tsx';
import { journal } from './plugin.ts';
import { app, messages, JournalKind, JournalView, Journal, type Entry, type Result } from './contract.ts';
import css from './journal.module.css';

const themes = ['Light','Dark','Auto'] as const;
const themeChoice = plugin('jeroendee.journal').pageSlot<typeof themes[number]>('theme', {
  initial:'Auto', stored:{version:1,schema:oneOf(...themes)},
});
const glyph: PixelGlyph = {columns:5,cells:[
  [0,0,'cyan'],[1,0,'cyan'],[2,0,'cyan'],[3,0,'cyan'],[4,0,'cyan'],
  [0,1,'cyan'],[1,1,'coral'],[4,1,'cyan'],[0,2,'cyan'],[1,2,'coral'],[4,2,'cyan'],
  [0,3,'cyan'],[1,3,'coral'],[4,3,'cyan'],[0,4,'cyan'],[1,4,'cyan'],[2,4,'cyan'],[3,4,'cyan'],[4,4,'cyan'],
]};
function Tile({onTile}:HomeTileProps) {
  const me = useMe();
  const owner = me?.kind === 'person' && me.owner;
  const pi = useWorkspace(PI_WORKSPACE,['info']);
  const workspace = pi.kind === 'ready' ? pi.held.data.info.workspace : undefined;
  const things = useThings(workspace ?? PI_WORKSPACE,{kind:JournalKind});
  const thing = things.kind === 'ready' ? things.rows[0]?.thing : undefined;
  const links = useLinks();
  // Wait for the target before offering the tile. Old bookmarks still open the standalone app.
  const loading = pi.kind === 'loading' || things.kind === 'loading';
  const path = workspace && thing ? links.href({kind:'thing',workspace,thing},{kind:'view',view:JournalView}) : homePath([],app);
  useLayoutEffect(() => {
    onTile(owner && !loading ? {title:'Journal',glyph,path} : null);
  },[owner,loading,onTile,path]);
  return null;
}
const errors = {
  setup: 'Check journal.json and its file permissions on the Pi Roam server.',
  permission: 'Check your SilverBullet token and write access.',
  format: 'Check the journal template and the Add entry button in SilverBullet.',
  retry: 'Could not confirm the save. Your text is still here.',
};
const pad = (n:number) => String(n).padStart(2,'0');
const dayOf = (d:Date) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
function Page() {
  const me = useMe();
  return me?.kind === 'person' && me.owner ? <Editor/> : <p>Only a Pi owner can open Journal.</p>;
}
function Editor() {
  const [theme,setTheme] = usePageSlot(themeChoice);
  const hold = useHeld(Journal,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const {overlap} = useAction(held);
  const input = useRef<HTMLTextAreaElement>(null);
  const [now,setNow] = useState(() => new Date());
  const [text,setText] = useState('');
  const [pending,setPending] = useState<Entry>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState('');
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()),10000);
    return () => window.clearInterval(timer);
  },[]);
  function change(text:string) {
    setText(text); setPending(undefined); setError(''); setSaved('');
  }
  async function submit() {
    if (!held || busy || !text.trim()) return;
    const date = new Date();
    const entry = pending ?? {text,id:crypto.randomUUID(),day:dayOf(date),time:`${pad(date.getHours())}:${pad(date.getMinutes())}`};
    setNow(date);
    setPending(entry);
    setBusy(true);
    setError('');
    let status:Result = 'retry';
    try {
      const response = await overlap(ctx => held.plain.save(entry,ctx));
      if (response.kind === 'done') status = response.value;
    } catch { /* Retry the same entry after a connection loss. */ }
    if (status === 'saved') {
      setSaved(`Saved at ${entry.time}`);
      setText('');
      setPending(undefined);
    } else setError(errors[status]);
    setBusy(false);
    input.current?.focus();
  }
  const day = pending?.day ?? dayOf(now);
  return <main className={css.screen} data-theme={theme}>
    <section className={css.paper}>
      <header><div><h1><svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7">
        <rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 3v18m3-13h5m-5 4h3"/>
      </svg>Journal</h1>
      <time dateTime={day}>{new Date(`${day}T12:00`).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'long',year:'numeric'})}</time></div>
      <div className={css.themes} role="group" aria-label="Color theme">
        {themes.map(name => <button key={name} type="button" aria-pressed={theme === name}
          title={name === 'Auto' ? 'Follow the device theme' : name} onClick={() => setTheme(name)}>{name}</button>)}
      </div></header>
      <textarea ref={input} autoFocus aria-label="Journal entry" placeholder="What’s on your mind?" value={text} readOnly={busy}
        onChange={event => change(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!event.repeat) void submit();
          }
        }}/>
      {/https?:\/\//i.test(text) && <Summaries text={text} saving={busy} change={change}/>}
      <footer><span>Markdown supported</span><kbd>Ctrl + Enter</kbd>
        <button disabled={!held || busy || !text.trim()} onClick={() => void submit()}>{busy?'Saving…':error?'Retry':'Save'}</button>
      </footer>
      <div role="status" className={css.status} data-error={!!error || !held}>
        {error || saved || (!held ? 'Waiting for Pi Roam…' : '')}
      </div>
    </section>
  </main>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  thingPage(self,JournalKind,{
    title:messages.message('title'),icon:DraftIcon,
    face:{share:false,manage:[]},
    views:[{id:JournalView,title:messages.message('title'),area:'main',component:Page,read:[]}],
  });
  appView(self,{id:app,title:messages.message('title'),icon:DraftIcon,component:Page});
  homePart(self,{slot:'tile',part:journal.id('tile'),component:Tile});
});
