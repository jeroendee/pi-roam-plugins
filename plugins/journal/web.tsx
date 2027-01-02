import { defineFacet, PI_WORKSPACE, oneOf, Translations } from '@earendil-works/pi-roam/v1';
import { appView, thingPage, useLinks, useWorkspace, useThings, homePath, plugin, usePageSlot, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Summaries, type ReviewState } from './summaries.tsx';
import { journal } from './plugin.ts';
import { app, messages, JournalKind, JournalView, Journal, type Entry, type Result } from './contract.ts';
import css from './journal.module.css';

const themes = ['Auto','Light','Dark'] as const;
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
function JournalIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M3 2H21V22H3Z M7 2V22 M12 2V13L15 10L18 13V2"/>
  </svg>;
}
// Keep private drafts across navigation in this page, not in persistent storage.
// A save and its retry identity must outlive the editor that started it too.
type Draft = ReviewState & {text:string; pending?:Entry; busy?:boolean; error?:string; saved?:string};
const draft = plugin('jeroendee.journal').pageSlot<Draft>('draft',{initial:{text:''}});
function Page() {
  const me = useMe();
  return me?.kind === 'person' && me.owner ? <Editor key={me.person} person={me.person}/> : <p>Only a Pi owner can open Journal.</p>;
}
function Editor({person}:{person:string}) {
  const [theme,setTheme] = usePageSlot(themeChoice);
  const hold = useHeld(Journal,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const {overlap} = useAction(held);
  const input = useRef<HTMLTextAreaElement>(null);
  const [now,setNow] = useState(() => new Date());
  const [currentDraft,setDraft] = usePageSlot(draft,person);
  const {text,pending,busy=false,error,saved,blocks=[],index=0} = currentDraft;
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()),10000);
    return () => window.clearInterval(timer);
  },[]);
  function change(text:string, nextBlocks=blocks) {
    const hasLink = /https?:\/\//i.test(text);
    setDraft(hasLink ? {text,index,blocks:nextBlocks.filter(b => text.includes(b.inserted))} : {text});
  }
  async function submit() {
    if (!held || busy || !text.trim()) return;
    const date = new Date();
    const entry = pending ?? {text,id:crypto.randomUUID(),day:dayOf(date),time:`${pad(date.getHours())}:${pad(date.getMinutes())}`};
    setNow(date);
    setDraft({text,blocks,index,pending:entry,busy:true});
    let status:Result = 'retry';
    try {
      const response = await overlap(ctx => held.plain.save(entry,ctx));
      if (response.kind === 'done') status = response.value;
    } catch { /* Retry the same entry after a connection loss. */ }
    const result:Draft = status === 'saved'
      ? {text:'',saved:`Saved at ${entry.time}`}
      : {text,blocks,index,pending:entry,error:errors[status]};
    setDraft(current => current.pending?.id === entry.id ? result : current);
    input.current?.focus();
  }
  const day = pending?.day ?? dayOf(now);
  const date = new Date(`${day}T12:00`);
  const weekday = date.toLocaleDateString('en-GB',{weekday:'long'});
  const dayMonth = date.toLocaleDateString('en-GB',{day:'numeric',month:'long'});
  return <main className={css.screen} data-theme={theme}>
    <section className={css.paper}>
      <header><h1><JournalIcon/>Journal</h1>
      <div className={css.themes} role="group" aria-label="Color theme">
        {themes.map(name => <button key={name} type="button" aria-pressed={theme === name}
          title={name === 'Auto' ? 'Follow the device theme' : name} onClick={() => setTheme(name)}>{name}</button>)}
      </div></header>
      <time dateTime={day}>{weekday}, {dayMonth}</time>
      <textarea ref={input} autoFocus aria-label="Journal entry" placeholder="What’s on your mind?" value={text} readOnly={busy}
        onChange={event => change(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!event.repeat) void submit();
          }
        }}/>
      <Summaries blocks={blocks} index={index} setIndex={index => setDraft(current => ({...current,index}))}
        text={text} saving={busy} change={change}>
        <button className={css.save} aria-keyshortcuts="Control+Enter Meta+Enter"
          disabled={!held || busy || !text.trim()} onClick={() => void submit()}>
          {busy?'Saving…':error?'Retry':'Save'}
          <kbd aria-hidden="true">Ctrl<svg width="19" height="18" viewBox="0 0 20 18" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M18 2V11H2M8 5L2 11L8 17"/>
          </svg></kbd>
        </button>
      </Summaries>
      <div role="status" className={css.status} data-error={!!error || !held}>
        {error || saved || (!held ? 'Waiting for Pi Roam…' : '')}
      </div>
    </section>
  </main>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  thingPage(self,JournalKind,{
    title:messages.message('title'),icon:JournalIcon,
    face:{share:false,manage:[]},
    views:[{id:JournalView,title:messages.message('title'),area:'main',component:Page,read:[]}],
  });
  appView(self,{id:app,title:messages.message('title'),icon:JournalIcon,component:Page});
  homePart(self,{slot:'tile',part:journal.id('tile'),component:Tile});
});
