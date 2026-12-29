import { tldr } from './plugin.ts';
import { defineFacet, Translations } from '@earendil-works/pi-roam/v1';
import { appView, homePath, ShapesIcon, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { useLayoutEffect, useState } from 'react';
import { app, Reader } from './contract.ts';
import css from './reader.module.css';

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

type Result = {title:string; source:string; summary:string; points:readonly string[]};
function Page() {
  const hold = useHeld(Reader,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const {run} = useAction(held);
  const [url,setUrl] = useState('');
  const [ai,setAi] = useState(false);
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState<Result>();
  const [status,setStatus] = useState('');
  function clear() { setResult(undefined); setStatus(''); }
  async function submit() {
    if (!held || busy) return;
    clear(); setBusy(true);
    try {
      const answer = await run(ctx => held.plain.read({url:url.trim(),ai},ctx));
      if (answer.kind !== 'done') setStatus('Geen antwoord van de server. Probeer het opnieuw.');
      else if (answer.value.error) setStatus(answer.value.error);
      else setResult(answer.value);
    } catch { setStatus('Geen verbinding met de server.'); }
    finally { setBusy(false); }
  }
  async function copy(r: Result) {
    try {
      await navigator.clipboard.writeText([r.title,r.summary,...r.points.map(p => `• ${p}`),r.source].filter(Boolean).join('\n'));
      setStatus('Gekopieerd.');
    } catch { setStatus('Kopiëren lukt niet. Selecteer de tekst handmatig.'); }
  }
  return <main className={css.page}><div className={css.column}>
    <h1>TL;DR</h1>
    <form onSubmit={e => {e.preventDefault(); void submit();}}>
      <label htmlFor="article-url">Link naar een openbaar artikel</label>
      <div className={css.row}>
        <input id="article-url" type="url" placeholder="https://…" required value={url} disabled={busy}
          onChange={e => {clear(); setUrl(e.target.value);}} />
        <button disabled={!held || busy || !url.trim()}>{busy ? 'Bezig…' : ai ? 'Vat samen' : 'Toon kernzinnen'}</button>
      </div>
      <label><input type="checkbox" disabled={busy} checked={ai} onChange={e => {clear(); setAi(e.target.checked);}} /> Nederlandse AI-samenvatting</label>
      <p>{ai ? 'De server stuurt de artikeltekst naar OpenAI. Hiervoor gelden API-kosten.' : 'De app kiest lokaal maximaal drie zinnen in de brontaal.'}</p>
    </form>
    <div role="status" style={{minHeight:24}}>{hold.kind === 'failed' || hold.kind === 'unavailable' ? 'Lezer niet beschikbaar. Alleen de eigenaar heeft toegang.' : busy ? 'Artikel verwerken…' : status}</div>
    {result && <article>
      <a href={result.source} target="_blank" rel="noreferrer">{new URL(result.source).hostname} · Open origineel ↗</a>
      <h2>{result.title}</h2>
      {result.summary && <p>{result.summary}</p>}
      <h3>{result.summary ? 'Kernpunten' : 'Kernzinnen'}</h3>
      <ul>{result.points.map((p,i) => <li key={i}>{p}</li>)}</ul>
      <button onClick={() => void copy(result)}>Kopieer met bron</button>
    </article>}
  </div></main>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  appView(self,{id:app,title:messages.message('title'),icon:ShapesIcon,component:Page});
  homePart(self,{slot:'tile',part:tldr.id('tile'),component:Tile});
});
