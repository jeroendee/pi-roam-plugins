import {
  and, arr, eq, evolveTable, type FacetHost, int, json, lt, method, obj, oneOf, PersonId,
  type PiRoamPrincipal, query, str,
} from '@earendil-works/pi-roam/v1';
import { Saved, historyPage } from './contract.ts';
import { tldr } from './plugin.ts';

// UUIDv7 sorts by creation time. Separate requests for the same URL keep separate results.
export const SavedV1 = obj({
  id:str(), created:int(), language:oneOf('English','Dutch'), model:str(),
  title:str(), source:str(), summary:str(), points:arr(str()),
});
export const EntriesV1 = tldr.table('history', {
  version: 1,
  columns: { person: PersonId, id: str(), result: json(SavedV1,{version:1}) },
  key: ['person','id'],
});

// Only the allowed language values changed. Chord validates each old result against Saved on read.
const Entries = evolveTable(EntriesV1, t =>
  t.json('result',json(Saved,{version:2,migrate: old => old as Saved})),
);

// Separate from Saved: old summaries need no rewrite. An empty icon is a temporary miss.
const Icons = tldr.table('favicons', {
  version: 1,
  columns: { person:PersonId, origin:str(), data:str(), checked:int() },
  key: ['person','origin'],
});
const newest = (person:PersonId,before:string) => query(Entries).where(row => before
  ? and(eq(row.person,person),lt(row.id,before)) : eq(row.person,person))
  .orderBy(row => row.id,'desc');

export const History = tldr.local('history-store', {
  version: 4, params: {},
  members: {
    remove: method(obj({ person:PersonId, id:str() })),
    icon: method(obj({ person:PersonId, origin:str() }),obj({data:str(),checked:int()})),
    remember: method(obj({ person:PersonId, id:str(), origin:str(), data:str() })),
    source: method(obj({ person:PersonId, id:str() }),str()),
    save: method(obj({ person:PersonId, result:Saved })),
    page: method(obj({ person:PersonId, before:str() }),historyPage),
  },
});

export function serveHistory(host:FacetHost<PiRoamPrincipal>) {
  host.serve(History, (_,self) => {
    const entries = self.table(Entries);
    const icons = self.table(Icons);
    return {
      icon: (key,ctx) => self.tx(async tx => {
        const row = await tx.get(icons,key);
        return {data:row?.data ?? '',checked:row?.checked ?? 0};
      },ctx),
      remember: ({person,id,origin,data},ctx) => self.tx(async tx => {
        // A deletion can finish while the site is responding.
        const row = await tx.get(entries,{person,id});
        if (row && new URL(row.result.source).origin === origin) {
          tx.put(icons,{person,origin,data,checked:Date.now()});
        }
        return null;
      },ctx),
      remove: (key,ctx) => self.tx(async tx => {
        const row = await tx.get(entries,key);
        if (!row) return null;
        tx.delete(entries,key);
        const person = key.person;
        const origin = new URL(row.result.source).origin;
        if (!await tx.get(icons,{person,origin})) return null;
        // Keep shared icons until the last summary for this site is removed.
        let before = '';
        for (;;) {
          const {items} = await tx.page(entries,newest(person,before),50);
          if (items.some(r => r.id !== key.id && new URL(r.result.source).origin === origin)) return null;
          if (items.length < 50) break;
          before = items[items.length-1].id;
        }
        tx.delete(icons,{person,origin});
        return null;
      },ctx),
      source: (key,ctx) => self.tx(async tx => (await tx.get(entries,key))?.result.source ?? '',ctx),
      save: ({person,result},ctx) => self.tx(async tx => {
        tx.put(entries,{person,id:result.id,result});
        return null;
      },ctx),
      page: ({person,before},ctx) => self.tx(async tx => {
        const {items} = await tx.page(entries,newest(person,before),21);
        return {items:items.slice(0,20).map(row => row.result), more:items.length > 20};
      },ctx),
    };
  });
}
