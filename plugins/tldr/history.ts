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

export const History = tldr.local('history-store', {
  version: 3, params: {},
  members: {
    remove: method(obj({ person:PersonId, id:str() })),
    source: method(obj({ person:PersonId, id:str() }),str()),
    save: method(obj({ person:PersonId, result:Saved })),
    page: method(obj({ person:PersonId, before:str() }),historyPage),
  },
});

export function serveHistory(host:FacetHost<PiRoamPrincipal>) {
  host.serve(History, (_,self) => {
    const entries = self.table(Entries);
    return {
      remove: (key,ctx) => self.tx(async tx => {
        tx.delete(entries,key);
        return null;
      },ctx),
      source: (key,ctx) => self.tx(async tx => (await tx.get(entries,key))?.result.source ?? '',ctx),
      save: ({person,result},ctx) => self.tx(async tx => {
        tx.put(entries,{person,id:result.id,result});
        return null;
      },ctx),
      page: ({person,before},ctx) => self.tx(async tx => {
        const newest = query(Entries).where(row => before
          ? and(eq(row.person,person),lt(row.id,before)) : eq(row.person,person))
          .orderBy(row => row.id,'desc');
        const {items} = await tx.page(entries,newest,21);
        return {items:items.slice(0,20).map(row => row.result), more:items.length > 20};
      },ctx),
    };
  });
}
