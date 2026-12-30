import { defineFacet, Translations } from '@earendil-works/pi-roam/v1';
import { appView, homePath, ShapesIcon, useAction, useHeld, useMe } from '@earendil-works/pi-roam/v1/web';
import { homePart, type HomeTileProps, type PixelGlyph } from '@earendil-works/pi-roam/v1/web/home';
import { useEffect, useLayoutEffect, useState } from 'react';
import { cybertron } from './plugin.ts';
import { app, Monitor, type Sample } from './contract.ts';
import { Crest, Skyline } from './art.tsx';
import css from './monitor.module.css';

const words = {title:'Cybertron'};
const messages = cybertron.messages({en:words,de:words});
const glyph: PixelGlyph = {columns:5,cells:[
  [0,0,'coral'],[4,0,'coral'],[2,0,'coral'],[1,1,'coral'],[3,1,'coral'],
  [0,2,'cyan'],[4,2,'cyan'],[2,2,'coral'],[1,3,'coral'],[3,3,'coral'],[2,4,'coral'],
]};
function Tile({onTile}:HomeTileProps) {
  const me = useMe();
  const owner = me?.kind === 'person' && me.owner;
  useLayoutEffect(() => {
    onTile(owner ? {title:words.title,glyph,path:homePath([],app)} : null);
  },[owner,onTile]);
  return null;
}

const icons = {
  CPU:'M5 5H19V19H5ZM9 9H15V15H9ZM9 2V5M15 2V5M9 19V22M15 19V22M2 9H5M2 15H5M19 9H22M19 15H22',
  RAM:'M2 6H22V17H2ZM6 9V14M10 9V14M14 9V14M18 9V14M6 17V20M10 17V20M14 17V20M18 17V20',
  Disk:'M2 13L5 5H19L22 13V19H2ZM2 13H22M5 16H8M10 16H12',
};
function Meter({name,data}:{name:keyof typeof icons;data?:Sample}) {
  const volume = name === 'CPU' ? undefined : name === 'RAM' ? data?.ram : data?.disk;
  const value = volume ? volume.used/volume.total*100 : data ? data.cpu/10 : 0;
  const gib = (n:number) => (n/2**30).toFixed(1);
  return <section>
    <h2><svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" aria-hidden="true"><path d={icons[name]}/></svg>{name}</h2>
    <div className={css.dial}>
      <svg viewBox="0 0 240 172" aria-hidden="true">
        {Array.from({length:60},(_,i) => <path key={i} d="M120 12V30" strokeWidth="5.1"
          transform={`rotate(${i*4-118} 120 120)`} stroke={i<value*.6?'currentColor':'#334263'}/>)}
        <path d="M47 162A84 84 0 1 1 193 162" stroke="currentColor" opacity=".55" fill="none"/>
      </svg>
      <strong>{data?value.toFixed(1):'—'}<small>%</small></strong>
      <span>Used</span>
    </div>
    <p>{volume ? `${gib(volume.used)} / ${gib(volume.total)} GiB` : data ? `${data.cores} logical CPUs` : '—'}</p>
  </section>;
}

function Page() {
  const hold = useHeld(Monitor,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const sample = held?.plain.sample;
  const {overlap} = useAction(held);
  const [reading,setReading] = useState<{data:Sample; time:Date}>();
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    if (!sample) return;
    let active = true;
    let timer:number;
    async function poll() {
      if (!sample || !active) return;
      const stale = window.setTimeout(() => {if (active) setFailed(true);},6000);
      try {
        const result = await overlap(ctx => sample({},ctx));
        if (!active) return;
        if (result.kind === 'done') {
          setReading({data:result.value,time:new Date()});
          setFailed(false);
        } else setFailed(true);
      } catch {
        if (active) setFailed(true);
      } finally {
        window.clearTimeout(stale);
        if (active) timer = window.setTimeout(poll,1500);
      }
    }
    void poll();
    return () => {active=false; window.clearTimeout(timer);};
  },[sample,overlap]);
  const offline = failed || hold.kind === 'failed' || hold.kind === 'unavailable';
  const data = !offline && sample ? reading?.data : undefined;
  const minutes = Math.floor((data?.uptime ?? 0)/60);
  return <main className={css.screen}>
    <div className={css.console}>
      <header><Skyline/><div><Crest/><h1>Cybertron</h1></div><b>Server monitor</b></header>
      <div className={css.strip}>
        <span role="status" data-live={!!data}>{offline?'Unavailable':data?'Live':'Connecting'}</span>
        <span>{data ? `Updated ${reading?.time.toLocaleTimeString('en-GB')}` : '—'}</span>
      </div>
      <div className={css.meters}>
        <Meter name="CPU" data={data}/><Meter name="RAM" data={data}/><Meter name="Disk" data={data}/>
      </div>
      <footer><span>Uptime <b>{data?`${Math.floor(minutes/1440)}d ${Math.floor(minutes/60)%24}h ${minutes%60}m`:'—'}</b></span><span>Disk <b>Root /</b></span></footer>
    </div>
  </main>;
}
export default defineFacet((_host,self) => {
  self.contribute(Translations,messages.translations);
  appView(self,{id:app,title:messages.message('title'),icon:ShapesIcon,component:Page});
  homePart(self,{slot:'tile',part:cybertron.id('tile'),component:Tile});
});
