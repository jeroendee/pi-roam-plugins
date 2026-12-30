import { test } from 'node:test';
import assert from 'node:assert/strict';
import { links, preview, replace } from './draft.ts';
import { parseSummary, prompt } from './summary.ts';

test('only the selected link changes; a Markdown label, notes and the other link survive undo', () => {
  const text = 'My thoughts\n\n[Read](https://example.org/a)\n\nAlso: https://example.net/video.';
  const choices = links(text);
  assert.deepEqual(choices.map(c => c.url),['https://example.org/a','https://example.net/video']);
  const original = choices[0]!;
  const first = preview(text, original, 'The article', 'Een korte samenvatting.');
  const edited = replace(text,original,first.inserted);
  assert.equal(edited,'My thoughts\n\n[Read — The article](https://example.org/a)\n\n> Een korte samenvatting.\n\nAlso: https://example.net/video.');
  const range = {...original,raw:first.inserted};
  assert.equal(replace(edited,range,original.raw),text);
  const next = preview(text,original,'The article','Een andere tekst.');
  assert.equal(replace(edited,range,next.inserted),edited.replace('Een korte samenvatting.', 'Een andere tekst.'));
});

test('recognize balanced URL parentheses, query strings and autolinks', () => {
  assert.equal(links('No link').length,0);
  assert.equal(links('(https://example.org/wiki/A_(B)).')[0]?.url,'https://example.org/wiki/A_(B)');
  assert.equal(links('<https://one.org/?x=42&y=3>')[0]?.raw,'<https://one.org/?x=42&y=3>');
});

test('source and model output cannot introduce active Markdown or SilverBullet expressions', () => {
  const text = 'https://example.org/a_(b)';
  const block = preview(text,links(text)[0]!,'](javascript:bad)\n```space-lua','${danger()} [[page]] <script>\n# test');
  assert.doesNotMatch(block.inserted,/\$\{|\[\[|\]\(javascript|```|<script>|\n#/);
  assert.match(block.inserted,/https:\/\/example.org\/a_%28b%29/);
});

test('ask for Dutch text, reject malformed, empty and overlong summaries', () => {
  assert.match(prompt('Source text'),/Nederlands/);
  for (const summary of ['','Eén. Twee. Drie. Vier.','X'.repeat(1201)]) {
    assert.equal(parseSummary(JSON.stringify({summary})), '');
  }
  assert.equal(parseSummary('not json'),'');
  assert.equal(parseSummary('{"summary":"Eén. Twee. Drie."}'),'Eén. Twee. Drie.');
});

test('a closing Markdown delimiter ends the URL even without whitespace', () => {
  const raw = '[Lees](https://example.org/a)';
  assert.deepEqual(links(raw+',mijn-privé-notitie'),[{start:0,raw,url:'https://example.org/a'}]);
  assert.equal(links('[https://example.org](https://example.org)').length,1);
  assert.equal(links('[wiki](https://example.org/A_(B)),privé')[0]?.url,'https://example.org/A_(B)');
});

test('insert after inline prose and restore the whole paragraph on undo', () => {
  const text = 'Lees https://example.org. Erg goed!\n\nVolgende gedachte.';
  const link = links(text)[0]!;
  const block = preview(text,link,'Voorbeeld','Inhoud.');
  const changed = replace(text,{...link,raw:block.replaced},block.inserted);
  assert.equal(changed,'Lees [Voorbeeld](https://example.org/). Erg goed!\n\n> Inhoud.\n\nVolgende gedachte.');
  assert.equal(replace(changed,{...link,raw:block.inserted},block.replaced),text);
});
