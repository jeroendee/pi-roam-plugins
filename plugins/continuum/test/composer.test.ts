import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
  BROWSER_SKIP,
  DESKTOP,
  openPage,
  owner,
  testHarness,
  TEST_MODEL_PROVIDER,
} from "@earendil-works/pi-roam/v1/testing";

const root = fileURLToPath(new URL("../", import.meta.url));
test("owner can enable and disable recall in the composer", { skip: BROWSER_SKIP }, async (t) => {
  const page = await openPage({ plugins: [root, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, ctx);
  t.after(() => page.close(ctx));
  const h = await testHarness(page.server, { plugins: [root] }, ctx);
  const id = h.session;
  await h.close(ctx);
  const pi = await page.server.host.root(async (c) => (await c.get(Things, {})).pi({}, c), ctx);
  await page.open(`/w/${pi}/${id}?app=pi.coding.app`);
  const browser = page.browser;
  async function press(label: string) {
    const selector = `Array.from(document.querySelectorAll('button')).find(x => x.textContent.trim() === ${JSON.stringify(label)} && x.offsetWidth && !x.disabled)`;
    await browser.wait(`!!${selector}`);
    await browser.evaluate(`${selector}.click()`);
  }
  const brain = `document.querySelector('button[data-continuum-recall]')`;
  await browser.wait(`!!${brain}`);
  await browser.wait(`!!${brain}?.closest('span')?.nextElementSibling?.matches('[data-coding-here]')`);
  assert.ok(await browser.evaluate(`!${brain}.querySelector('b') && ${brain}.offsetWidth >= 32`));
  await browser.evaluate(`${brain}.click()`);
  await press("Enable agent recall for this session");
  await press("Turn off agent recall");
  await browser.wait(`document.body.innerText.includes('Enable agent recall for this session')`);
  async function choose(value: string) {
    await browser.evaluate(
      `(()=>{const el=document.querySelector('select[aria-label="Agent recall mode"]');el.value='${value}';el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
    );
  }
  await choose("automatic");
  await browser.wait(`${brain}.title.includes('Recall · Agent on')`);
  await press("Pause in this session");
  await browser.wait(`${brain}.title.includes('Recall · Paused')`);
  await press("Resume in this session");
  await browser.wait(`${brain}.title.includes('Recall · Agent on')`);
  await choose("off");
  await browser.wait(`!${brain}.title.includes('Recall · Agent on')`);
  await press("Close");
  await page.open(`/w/${pi}/${id}?app=pi.coding.app&modal=pi.chrome.me/preferences`);
  await browser.wait(
    `document.body.innerText.includes("Continuum · Agent recall") && document.body.innerText.includes("Off")`,
  );
  assert.deepEqual(browser.errors, []);
});
