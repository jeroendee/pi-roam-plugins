import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKGROUND_CONTEXT as context } from '@earendil-works/pi-roam/v1';
import { Things } from '@earendil-works/pi-roam/v1/server';
import { ids, owner, person, TEST_MODEL_PROVIDER, testModelProvider, testServer } from '@earendil-works/pi-roam/v1/testing';
import { History } from './history.ts';
import { Reader } from './contract.ts';

test('Selected Pi Roam provider returns a summary for a public article', async () => {
  assert.ok(process.env.TLDR_ROOT,"Set TLDR_ROOT to the plugin runtime directory.");
  const t = await testServer({plugins:[process.env.TLDR_ROOT,TEST_MODEL_PROVIDER]},context);
  try {
    const user = await owner(t,context);
    const workspace = await t.host.root(async ctx => (await ctx.get(Things,{})).pi({},ctx),context);
    const expected = {summary:'Python is a high-level language.',points:['Readable','Dynamic','Interpreted']};
    await testModelProvider(t,{workspace,by:user,script:["Wrong provider"]},context);
    const provider = await testModelProvider(t,{workspace,by:user,script:[JSON.stringify(expected)]},context);
    const model = {provider,model:ids.model('faux-1'),thinking:'off'} as const;
    const client = await t.client(user,context);
    const result = await client.root(async ctx => (await ctx.get(Reader,{})).read({
      model,language:'Auto',url:'https://www.python.org/doc/essays/blurb/',
    },ctx),context);
    assert.equal(result.error,'');
    assert.equal(result.result?.language,'English');
    assert.equal(result.result?.summary,expected.summary);
    assert.deepEqual(result.result?.points,expected.points);
    const page = await client.root(async ctx => {
      const reader = await ctx.get(Reader,{});
      const failed = await reader.read({model,language:'English',url:'https://127.0.0.1'},ctx);
      assert.equal(failed.result,null);
      return reader.history({before:''},ctx);
    },context);
    assert.deepEqual(page.items,[result.result]);
    assert.equal(page.more,false);
    const other = await person(t,{name:'Other'},context);
    await t.host.root(async ctx => {
      const history = await ctx.get(History,{});
      const saved = page.items[0];
      for (let i=1; i<=21; i++) {
        await history.save({person:other.person,result:{...saved,id:String(i).padStart(3,'0')}},ctx);
      }
      const first = await history.page({person:other.person,before:''},ctx);
      assert.equal(first.items.length,20);
      assert.equal(first.more,true);
      assert.equal(first.items[0].id,'021');
      const last = await history.page({person:other.person,before:first.items[19].id},ctx);
      assert.deepEqual(last.items.map(item => item.id),['001']);
      assert.equal(last.more,false);
      assert.deepEqual((await history.page({person:user.person,before:''},ctx)).items,[saved]);
    },context);
    const saved = page.items[0];
    const key = {id:saved.id};
    await t.host.root(async ctx => {
      const history = await ctx.get(History,{});
      await history.save({person:other.person,result:saved},ctx);
      await history.save({person:user.person,result:{...saved,id:'same-url'}},ctx);
      assert.equal(await history.source({...key,person:user.person},ctx),saved.source);
      await history.remember({person:user.person,...key,origin:new URL(saved.source).origin,data:'local icon'},ctx);
    },context);
    await client.root(async ctx => {
      const reader = await ctx.get(Reader,{});
      assert.equal(await reader.favicon({id:'same-url'},ctx),'local icon');
      await reader.remove(key,ctx);
      await reader.remove(key,ctx);
      assert.equal(await reader.favicon(key,ctx),'');
      assert.deepEqual((await reader.history({before:''},ctx)).items.map(item => item.id),['same-url']);
    },context);
    await t.host.root(async ctx => {
      const history = await ctx.get(History,{});
      assert.equal(await history.source({...key,person:other.person},ctx),saved.source);
    },context);
  } finally { await t.close(context); }
});
