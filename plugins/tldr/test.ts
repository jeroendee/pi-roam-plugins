import assert from 'node:assert/strict';
import test from 'node:test';
import { article, allowed, extract, favicon, iconData, publicUrl } from './article.ts';
import { parseSummary, prompt, summaryLanguage } from './summary.ts';

test('Only public IPv4 over HTTPS', async () => {
  for (const raw of ['http://example.org','https://[::1]','https://a:b@example.org','https://example.org:8080']) {
    assert.throws(() => publicUrl(raw));
  }
  for (const ip of ['0.0.0.0','127.0.0.1','10.1.1.1','192.168.1.1','172.31.1.1','169.254.169.254','100.64.0.1','224.0.0.1','192.0.2.1','198.51.100.1','203.0.113.1']) {
    assert.equal(allowed(ip),false);
  }
  for (const ip of ['93.184.216.34','198.51.101.1','203.0.114.1']) assert.equal(allowed(ip),true);
  await assert.rejects(article("https://0x7f000001/"),/not public/);
});

test('Extract article paragraphs', async () => {
  const a = 'Het museum opent zaterdag de deuren van de nieuwe vleugel.';
  const b = 'De nieuwe vleugel van het museum biedt plaats aan honderd bezoekers.';
  const {text,title} = await extract(`<html><head><title>Kunst</title></head><body><article><p>${a} ${a}</p><p>${b}</p></article></body></html>`,new URL('https://example.org'));
  assert.equal(title,'Kunst');
  assert.ok(text.includes(a) && text.includes(b));
  assert.equal(summaryLanguage(text,'Auto'),'Dutch');
});

test('Require a real summary and three takeaways', () => {
  assert.match(prompt('Source','Dutch'),/in Dutch/);
  const expected = {summary:'A summary.',points:['One','Two','Three']};
  assert.deepEqual(parseSummary(JSON.stringify(expected)),expected);
  assert.throws(() => parseSummary(JSON.stringify({...expected,summary:''})));
  assert.throws(() => parseSummary('only quotes'));
});

test('Icons accept ICO and PNG signatures and fall back for other responses or private addresses', async () => {
  assert.match(iconData(Buffer.from('00000100','hex')), /^data:image\/x-icon;base64,/);
  assert.match(iconData(Buffer.from('89504e470d0a1a0a','hex')), /^data:image\/png;base64,/);
  assert.equal(iconData(Buffer.from('<svg></svg>')),'');
  assert.equal(iconData(Buffer.from('<html>Not found</html>')),'');
  assert.equal(await favicon('https://127.0.0.1/article'),'');
});

test('Auto uses the article language, falls back to English and respects overrides', () => {
  const french = 'Le musée ouvre samedi les portes de sa nouvelle aile. La nouvelle aile du musée accueille une centaine de visiteurs. ';
  const german = 'Der Sommer ist die schönste Zeit des Jahres. Viele Menschen fahren mit ihrer Familie in den Urlaub, um sich zu erholen. ';
  assert.equal(summaryLanguage(french,'Auto'),'French');
  assert.equal(summaryLanguage(german,'Auto'),'German');
  assert.equal(summaryLanguage(french.repeat(10)+german.repeat(5),'Auto'),'French');
  assert.equal(summaryLanguage('2026 1234 5678 '.repeat(20),'Auto'),'English');
  assert.equal(summaryLanguage(french,'Dutch'),'Dutch');
  assert.equal(summaryLanguage(german,'English'),'English');
});
