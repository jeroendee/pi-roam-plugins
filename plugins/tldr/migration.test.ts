import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  BACKGROUND_CONTEXT as context, createHost, defineFacet, type Facet, type Host,
  method, obj, openStore, PersonId, type PiRoamPrincipal, Server, sqliteBackend,
} from '@earendil-works/pi-roam/v1';
import { callerKey, openNodeSqliteDatabase } from '@earendil-works/pi-roam/v1/server';
import { ids } from '@earendil-works/pi-roam/v1/testing';
import { EntriesV1, History, SavedV1, serveHistory } from './history.ts';
import { tldr } from './plugin.ts';

// The previous local contract was at version 2 while the table was still at version 1.
const Previous = tldr.local('history-store', {
  version: 2, params: {},
  members: { save: method(obj({person:PersonId, result:SavedV1})) },
});
const previousFacet = defineFacet(host => {
  host.serve(Previous, (_,self) => {
    const entries = self.table(EntriesV1);
    return {
      save: ({person,result},ctx) => self.tx(async tx => {
        tx.put(entries,{person,id:result.id,result});
        return null;
      },ctx),
    };
  });
});

async function onStore(path:string, facet:Facet<PiRoamPrincipal>, work:(host:Host<PiRoamPrincipal>) => Promise<void>) {
  const store = await openStore(sqliteBackend(await openNodeSqliteDatabase(path)),context);
  const host = createHost<PiRoamPrincipal>({
    address:Server(), principal:{kind:'server'}, principalKey:callerKey,
    store, onError:error => assert.fail(error.kind),
  });
  try {
    await host.load([{name:'jeroendee.tldr',facet}],context);
    await work(host);
  } finally {
    await host.close(context);
    await store.close(context);
  }
}

test('Open v1 history and retain old summaries alongside a new language across restarts', async t => {
  const folder = await mkdtemp(join(tmpdir(),'tldr-migration-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  const path = join(folder,'history.db');
  const person = ids.person('reader');
  const english = {
    id:'001',created:1,language:'English' as const,model:'demo',source:'https://example.org/',
    title:'News',summary:'The museum opened.',points:['First','Second','Third'],
  };
  const dutch = {...english,id:'002',created:2,language:'Dutch' as const,summary:'Het museum is open.'};
  const french = {...english,id:'003',created:3,language:'French',summary:'Le musée est ouvert.'};
  await onStore(path,previousFacet,async host => {
    const old = await host.get(Previous,{},context);
    await old.save({person,result:english},context);
    await old.save({person,result:dutch},context);
  });
  const current = defineFacet(host => serveHistory(host));
  await onStore(path,current,async host => {
    const history = await host.get(History,{},context);
    assert.deepEqual(await history.page({person,before:''},context),{items:[dutch,english],more:false});
    await history.save({person,result:french},context);
  });
  await onStore(path,current,async host => {
    const history = await host.get(History,{},context);
    assert.deepEqual(await history.page({person,before:''},context),{items:[french,dutch,english],more:false});
  });
});

test('Icons survive restart, stay private and expire with the last matching history entry', async t => {
  const folder = await mkdtemp(join(tmpdir(),'tldr-icons-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  const path = join(folder,'history.db');
  const person = ids.person('reader');
  const other = ids.person('other');
  const origin = 'https://example.org';
  const icon = {person,origin,id:'100',data:'saved icon'};
  const result = {
    id:'100',created:1,language:'Dutch',model:'demo',source:origin+'/news',
    title:'News',summary:'Test',points:['First','Second','Third'],
  };
  const current = defineFacet(host => serveHistory(host));
  await onStore(path,current,async host => {
    const history = await host.get(History,{},context);
    await history.save({person,result},context);
    await history.save({person:other,result},context);
    await history.save({person,result:{...result,id:'001',source:origin+'/other'}},context);
    for (let i=10;i<62;i++) {
      await history.save({person,result:{...result,id:`0${i}`,source:'https://example.com/'}},context);
    }
    await history.remember(icon,context);
  });
  await onStore(path,current,async host => {
    const history = await host.get(History,{},context);
    const read = () => history.icon({person,origin},context);
    assert.equal((await read()).data,icon.data);
    assert.equal((await history.icon({person:other,origin},context)).checked,0);
    await history.remove({person,id:'100'},context);
    assert.equal((await read()).data,icon.data);
    await history.remove({person,id:'001'},context);
    await history.remember(icon,context);
    assert.deepEqual(await read(),{checked:0,data:''});
  });
});
