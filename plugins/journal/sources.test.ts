import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowed, article, Notice, post, source, transcript, videoSource, videoId } from './sources.ts';

test('reject nonpublic IPs, credentials and nonstandard URLs before connecting', async () => {
  for (const ip of ['0.0.0.0','127.0.0.1','10.1.1.1','192.168.1.1','172.31.1.1','169.254.169.254',
    '100.64.0.1','224.0.0.1','192.0.2.1','198.51.100.1','203.0.113.1','::1']) {
    assert.equal(allowed(ip),false,ip);
  }
  assert.equal(allowed('93.184.216.34'),true);
  for (const raw of ['http://example.org','https://[::1]','https://a:b@example.org',
    'https://example.org:8080','https://0x7f000001/','https://169.254.169.254/',
    'https://youtube.com@127.0.0.1/','https://example.org/'+ 'x'.repeat(4096)]) {
    await assert.rejects(source(raw),Notice);
  }
});

test('extract static article content without running embedded code or summarizing an empty page', () => {
  const url = new URL('https://example.org/news');
  const body = 'Het museum opent zaterdag de deuren van de nieuwe vleugel. '.repeat(5);
  const html = `<html><head><title>Kunst</title></head><body><article><p>${body}</p>
    <script>throw new Error('not article text')</script></article></body></html>`;
  assert.deepEqual(article(html,url),{title:'Kunst',text:body.trim()});
  assert.throws(() => article('<html><body>Sign in</body></html>',url),Notice);
});

test('only the fixed video ID reaches the YouTube extractor', () => {
  const id = 'aBC_-123456';
  for (const raw of [`youtu.be/${id}?list=123`,`www.youtube.com/watch?v=${id}&list=123`,
    `youtube.com/shorts/${id}`,`youtube-nocookie.com/embed/${id}`,`m.youtube.com/live/${id}`]) {
    assert.equal(videoId(new URL(`https://${raw}`)),id);
  }
  assert.equal(videoId(new URL(`https://youtube.com.example.org/watch?v=${id}`)),null);
  for (const path of ['playlist?list=999','watch?v=abcdefg',`watch?v=${id}%26other=1`,'shorts/a/b']) {
    assert.throws(() => videoId(new URL('https://youtube.com/'+path)),Notice);
  }
});

test('use timed JSON caption segments and skip metadata', () => {
  const data = {events:[{id:2},{segs:[{utf8:'De'},{utf8:' zon'}]},{segs:[{utf8:'\nkomt op.'}]}]};
  assert.equal(transcript(JSON.stringify(data)),'De zon komt op.');
  assert.equal(transcript('{"events":[]}'),'');
});

test('read only the requested X post text, not its author footer or script', async () => {
  const embed = (body:string) => JSON.stringify({author_name:'Ada',url:'https://x.com/ada/status/20',
    html:`<blockquote class="twitter-tweet"><p>${body}</p>Footer</blockquote><script>noise</script>`});
  assert.deepEqual(post(embed('Hallo &amp; welkom<br>Lezers!'),'20'),
    {title:'X post by Ada',text:'Hallo & welkom\nLezers!'});
  assert.throws(() => post(embed('Unrelated'),'21'),Notice);
  assert.throws(() => post(embed('https://t.co/example'),'20'),Notice);
  await assert.rejects(source('https://x.com/ada/status/20/other'),Notice);
});

test('use public context for a collection even without article prose', () => {
  const page = `<html><head><meta property="og:title" content="Product watch">
    <meta property="og:description" content="A collection of public reactions to a product."></head>
    <body><h1>Community reactions</h1><h2>Recent mentions</h2><script>secret()</script></body></html>`;
  const result = article(page,new URL('https://example.org/?private=1'));
  assert.equal(result.title,'Product watch');
  assert.equal(result.text,'');
  assert.match(result.context!,/collection of public reactions/);
  assert.match(result.context!,/Recent mentions/);
  assert.doesNotMatch(result.context!,/secret|private/);
});

test('preserve a bare title; use descriptive metadata without truncating an oversized article', () => {
  const url = new URL('https://example.org/');
  assert.throws(()=>article('<html><head><title>A long but ambiguous website title</title></head><body></body></html>',url),Notice);
  const context = 'Public map of the local cycle network.';
  const page = `<html><head><title>Map</title><meta name="description" content="${context}"></head><body><p>${'road '.repeat(13000)}</p></body></html>`;
  assert.deepEqual(article(page,url),{title:'Map',text:'',context:`Map\n${context}`});
});

test('retain the introduction above a large collection, not the individual posts', () => {
  const intro = 'This page tracks reports from several forums.';
  const post = '<article><p>Unrelated discussion from a visitor. </p></article>';
  const html = `<html><head><title>Reports</title></head><body><div><h1>Reports</h1>
    <p>This page tracks reports from <a href="/list">several forums</a>.</p></div>
    <section><h2>Issues</h2>${post.repeat(1800)}</section></body></html>`;
  const result = article(html,new URL('https://example.org/reports'));
  assert.ok(result.context?.includes(intro));
  assert.doesNotMatch(result.context!,/Unrelated discussion/);
});

test('use the entire long interview or fall back to metadata, never a partial transcript', () => {
  const description = 'A conversation with the guest about opportunities in tech.';
  for (const length of [60_001,105_821,180_000]) {
    const text = 'a'.repeat(length-4)+' end';
    assert.deepEqual(videoSource('Interview',text,description),{title:'Interview',text,kind:'transcript'});
  }
  const long = 'a'.repeat(180_001);
  assert.deepEqual(videoSource('Interview',long,description),
    {title:'Interview',text:'',kind:'video-description',context:`Interview\n${description}`});
  assert.throws(()=>videoSource('Interview',long,''),/180,000/);
  assert.throws(()=>videoSource('Interview','',undefined),/captions/);
});
