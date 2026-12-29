import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKGROUND_CONTEXT as context } from '@earendil-works/pi-roam/v1';
import { Things } from '@earendil-works/pi-roam/v1/server';
import { ids, owner, TEST_MODEL_PROVIDER, testModelProvider, testServer } from '@earendil-works/pi-roam/v1/testing';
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
      model,language:'English',url:'https://www.python.org/doc/essays/blurb/',
    },ctx),context);
    assert.equal(result.error,'');
    assert.equal(result.summary,expected.summary);
    assert.deepEqual(result.points,expected.points);
  } finally { await t.close(context); }
});
