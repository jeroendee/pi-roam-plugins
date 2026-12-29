import assert from 'node:assert/strict';
import test from 'node:test';
import { allowed, extract, publicUrl } from './article.ts';
import { highlights, read, summarize } from './summary.ts';

test('Only public IPv4 over HTTPS', async () => {
  for (const raw of ['http://example.org','https://[::1]','https://a:b@example.org','https://example.org:8080']) {
    assert.throws(() => publicUrl(raw));
  }
  for (const ip of ['0.0.0.0','127.0.0.1','10.1.1.1','192.168.1.1','172.31.1.1','169.254.169.254','100.64.0.1','224.0.0.1','192.0.2.1','198.51.100.1','203.0.113.1']) {
    assert.equal(allowed(ip),false);
  }
  for (const ip of ['93.184.216.34','198.51.101.1','203.0.114.1']) assert.equal(allowed(ip),true);
  assert.match((await read({url:'https://0x7f000001/',ai:false})).error,/openbaar/);
});

test('Extract paragraphs and keep distinct sentences in source order', async () => {
  const a = 'Het museum opent zaterdag de deuren van de nieuwe vleugel.';
  const b = 'De nieuwe vleugel van het museum biedt plaats aan honderd bezoekers.';
  const {text,title} = await extract(`<html><head><title>Kunst</title></head><body><article><p>${a} ${a}</p><p>${b}</p></article></body></html>`,new URL('https://example.org'));
  assert.equal(title,'Kunst');
  assert.deepEqual(highlights(text),[a,b]);
});

test('AI contract: send text as data and require three points', async () => {
  const expected = {summary:'Kort.',points:['A','B','C']};
  const reply = (content:unknown) => Response.json({choices:[{message:{content:JSON.stringify(content)}}]});
  assert.deepEqual(await summarize('Bron','test',async (_,init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store,false);
    assert.deepEqual(body.messages[1],{role:'user',content:'Bron'});
    return reply(expected);
  }),expected);
  await assert.rejects(summarize('Bron','test',async () => reply({...expected,points:[]})));
});
