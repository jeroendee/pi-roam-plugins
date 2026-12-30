import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insert, save } from './capture.ts';

const config = {url:'https://example.org/space/', token:'test'};
const entry = {id:crypto.randomUUID(), time:'09:02', day:'2026-12-29', text:'**Hello**\nhttps://example.org/'};
const widget = '${widgets.commandButton("Add entry", "Journal: Add Entry")}';
const original = `---\ntags: journal\ndate: "${entry.day}"\n---\n\n${widget}\n\n### 08:00\nExisting`;
const etag = '"sha256:abcd"';
const ok = (text:string) => new Response(text,{headers:{etag:'"sha256-typed:abcd"','x-silverbullet-revision':etag}});

test('create only, with local date, time and multiline Markdown', async () => {
  const calls:Request[] = [];
  const result = await save(config,{...entry,id:crypto.randomUUID()}, async (url,init) => {
    calls.push(new Request(url,init));
    return calls.length === 1 ? new Response(null,{status:404}) : ok('');
  });
  assert.equal(result,'saved');
  const write = calls.at(-1)!;
  assert.equal(write.method,'PUT');
  assert.equal(write.url,'https://example.org/space/.fs/Journal/2026-12-29.md');
  assert.equal(write.headers.get('if-none-match'),'*');
  assert.equal(await write.text(),original.split('###')[0]+`### 09:02\n${entry.text}\n`);
});

test('preserve metadata, prior entries and CRLF; reject a missing or ambiguous widget', () => {
  const page = original.replace('tags:', 'custom: true\ntags:').replaceAll('\n','\r\n');
  const updated = insert(page,entry)!;
  assert.ok(updated.startsWith(page.split('###')[0]+'### 09:02\r\n**Hello**\r\n'));
  assert.ok(updated.endsWith('\r\n\r\n### 08:00\r\nExisting'));
  assert.equal(insert(page.replace(widget,''),entry),undefined);
  assert.equal(insert(page+'\r\n'+widget,entry),undefined);
  assert.equal(insert('',entry),undefined);
});

test('conflict: re-read, retain concurrent edit and use the new ETag', async () => {
  const calls:Request[] = [];
  const responses = [ok(original),new Response(null,{status:412}),new Response(original+'!',{headers:{etag:'"new"'}}),ok('')];
  const result = await save(config,{...entry,id:crypto.randomUUID()},async (url,init) => {
    calls.push(new Request(url,init));return responses.shift()!;
  });
  assert.equal(result,'saved');
  assert.equal(calls[1]!.headers.get('if-match'),etag);
  assert.equal(calls[3]!.headers.get('if-match'),'"new"');
  assert.ok((await calls[3]!.text()).endsWith('Existing!'));
});

test('lost response: retry the same entry without duplication, even after another entry', async () => {
  let page = original;
  const request:typeof fetch = async (_,init) => {
    if (!init?.body) return ok(page);
    page = String(init.body);
    throw new Error('lost receipt');
  };
  assert.equal(await save(config,entry,request),'retry');
  page = insert(page,{...entry,id:crypto.randomUUID(),text:'Another'})!;
  assert.equal(await save(config,entry,request),'saved');
  assert.equal(page.split(entry.text).length,2);
});

test('never write after failed reads, weak validators or insecure configuration', async () => {
  for (const response of [new Response(null,{status:403}),new Response(original),new Response(original,{headers:{etag:'W/"weak"'}})]) {
    let count = 0;
    assert.notEqual(await save(config,{...entry,id:crypto.randomUUID()},async () => { count++; return response; }),'saved');
    assert.equal(count,1);
  }
  assert.equal(await save({...config,url:'http://example.org'},entry,async () => assert.fail()),'setup');
});

test('independent identical notes survive; retry and parallel clicks do not duplicate them', async () => {
  const first = {...entry, id:crypto.randomUUID()};
  const second = {...first, id:crypto.randomUUID()};
  let page = original;
  let writes = 0;
  const send:typeof fetch = async (_,init) => {
    if (!init?.body) return ok(page);
    writes++;
    page = String(init.body);
    return ok('');
  };
  const submit = () => save(config,first,send);
  assert.deepEqual(await Promise.all([submit(),submit()]),['saved','saved']);
  assert.equal(await save(config,second,send),'saved');
  assert.equal(await save(config,second,send),'saved');
  assert.equal(writes,2);
  const block = `### ${entry.time}\n${entry.text}\n\n`;
  assert.equal(page,original.replace('### 08:00',block+block+'### 08:00'));
});

test('a rejected write cannot claim another client’s identical note', async () => {
  const note = {...entry,id:crypto.randomUUID()};
  let page = original;
  let writes = 0;
  const result = await save(config,note,async (_,init) => {
    if (!init?.body) return ok(page);
    page = String(init.body);
    return ++writes === 1 ? new Response(null,{status:412}) : ok('');
  });
  assert.equal(result,'saved');
  assert.equal(page.split(note.text).length,3);
});

test('lost response with no blank line between widget and old heading', async () => {
  const note = {...entry,id:crypto.randomUUID()};
  let page = original.replace(`${widget}\n\n`, `${widget}\n`);
  const send:typeof fetch = async (_,init) => {
    if (!init?.body) return ok(page);
    page = String(init.body);
    throw new Error('lost receipt');
  };
  assert.equal(await save(config,note,send),'retry');
  assert.equal(await save(config,note,send),'saved');
  assert.equal(page.split(note.text).length,2);
  assert.ok(page.endsWith('\n\n### 08:00\nExisting'));
});
