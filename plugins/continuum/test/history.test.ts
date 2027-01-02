import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BACKGROUND_CONTEXT as ctx,
  sessionOf,
  withTicks,
  uuidv7,
  Workspace,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
  BROWSER_SKIP,
  DESKTOP,
  openPage,
  owner,
  person,
  TEST_MODEL_PROVIDER,
  testHarness,
  testModelProvider,
  testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { Permission } from "../recall.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
test("read and cite another worker's text, sample context and deny stale references", async (t) => {
  const plugins = [root, TEST_MODEL_PROVIDER];
  const page = BROWSER_SKIP ? null : await openPage({ plugins, as: owner, viewport: DESKTOP }, ctx);
  const server = page?.server ?? (await testServer({ plugins }, ctx));
  const by = await owner(server, ctx);
  const target = await testHarness(server, { plugins: [root] }, ctx);
  t.after(async () => {
    try {
      await target.close(ctx);
    } finally {
      await (page ?? server).close(ctx);
    }
  });
  const pi = await server.host.root(async (c) => (await c.get(Things, {})).pi({}, c), ctx);
  const provider = await testModelProvider(
    server,
    { workspace: pi, by, script: ["An adjacent reply."] },
    ctx,
  );
  const session = await server.host.root(async (c) => {
    const things = await c.get(Things, {});
    const made = await makeWorkspace(
      things,
      SessionWorkspace,
      {
        workspace: pi,
        name: "Source",
        by: { kind: "person", person: by.person },
        input: { model: { provider, model: "faux-1", thinking: "off" }, location: null },
      },
      c,
    );
    return sessionOf(made.workspace);
  }, ctx);
  const client = await server.client(by, ctx);
  const permission = client.hold(Permission, { session: target.session }, ctx);
  await permission.change({ enabled: true }, ctx);
  const full = "Indigo compass " + "x".repeat(5100) + " A decision was deferred.";
  await server.host.root(
    async (c) => {
      const feed = await c.get(AgentConversation, { session, conversation: ROOT_MAIN });
      await withTicks(feed, "send")!.submit({ parts: [full], whenBusy: "steer", requestId: uuidv7() }, c);
    },
    ctx,
    { principal: by },
  );
  async function tool(name: string, args: object) {
    const code = `return await tools.local__continuum__memory__${name}(${JSON.stringify(args)})`;
    target.respond([
      fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
      fauxAssistantMessage([fauxText("Done.")]),
    ]);
    assert.equal((await target.ask("check", ctx)).status, "done");
    const answer = target.results().at(-1)!.text;
    return JSON.parse(answer.slice(answer.lastIndexOf("Output:\n") + 8));
  }
  let hits;
  for (let n = 0; n < 10; n++) {
    hits = await tool("search", { query: "indigo compass" });
    if (hits.reminders.length) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.ok(hits.reminders.length, JSON.stringify(hits));
  const { ref, entry } = JSON.parse(hits.reminders[0]).matches[0];
  async function explore(mode: string, args = {}) {
    const result = await tool("explore", { ref, mode, ...args });
    assert.equal(result.status, "ready");
    return JSON.parse(result.reminders[0]);
  }
  async function waitForIdle() {
    for (let n = 0; n < 80; n++) {
      if (!(await server.workers(ctx))[session]) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail("Source worker did not go idle");
  }
  await waitForIdle();
  const leads = await tool("search", { query: "indigo | adjacent" });
  const lead = JSON.parse(leads.reminders[0]);
  assert.deepEqual(lead.matched, ["indigo", "adjacent"]);
  assert.equal(lead.matches.length, 2);
  const compact = await tool("search", { query: "indigo | adjacent", format: "hint" });
  const hint = JSON.parse(compact.reminders[0]);
  assert.equal(hint.clues, 2);
  assert.equal(hint.matches[0].ref, ref);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(leads).length);
  t.diagnostic(
    `Two real indexed synthetic messages: full ${JSON.stringify(leads).length}, hint ${JSON.stringify(compact).length} UTF-16 units`,
  );
  const found = await explore("passage", { query: "DECISION" });
  assert.equal(found.matchAt, full.indexOf("decision"));
  assert.equal(found.text, full.slice(found.offset));
  assert.equal((await explore("passage", { query: "missing" })).found, false);
  const first = await explore("read");

  const second = await explore("read", { offset: first.next });
  assert.equal(first.text + second.text, full);
  const size = (value) => JSON.stringify(value).length;
  const pages = size(first) + size(second);
  t.diagnostic(`Serialized reminders: pages ${pages}, passage ${size(found)} UTF-16 units`);
  assert.ok(size(found) < pages / 8);
  const citation = await explore("cite");
  assert.equal(citation.href, `/at/w/${session}/-/~c/1/~entry/${entry}?app=pi.coding.app`);
  assert.match(JSON.stringify(await explore("around")), /adjacent reply/);
  assert.match(JSON.stringify(await explore("session")), /Indigo compass/);
  assert.deepEqual((await tool("explore", { mode: "related", ref, query: "indigo compass" })).reminders, []);
  async function waitForActivity(count: number) {
    for (let i = 0; i < 100 && permission.activity.value.length !== count; i++)
      await new Promise((r) => setTimeout(r, 25));
    assert.equal(permission.activity.value.length, count);
  }
  await waitForActivity(10);
  const log = permission.activity.value;
  assert.doesNotMatch(JSON.stringify(log), /indigo|decision|deferred|adjacent|missing/i);
  assert.equal(log[0].kind, "related");
  assert.deepEqual(log[0].sources, []);
  assert.equal(log[1].kind, "session");
  assert.equal(log[1].sources.length, 2);
  assert.equal(log.filter((r) => r.kind === "read").length, 2);
  assert.deepEqual(
    log.filter((r) => r.kind === "passage").map((r) => r.sources.length),
    [0, 1],
  );
  if (page) {
    await page.open(`/w/${pi}/${target.session}?app=pi.coding.app`);
    const browser = page.browser;
    const count = permission.total.value;
    assert.ok(count > 10);
    const brain = `document.querySelector('button[data-continuum-recall]')`;
    await browser.wait(`${brain}?.querySelector('b')?.textContent === '${count}'`);
    assert.ok(await browser.evaluate(`!${brain}.querySelector('i')`));
    await browser.evaluate(`new MutationObserver((changes, observer) => {
      const ring = ${brain}.querySelector('i');
      if (ring) { window.recallPulse = getComputedStyle(ring).animationName; observer.disconnect(); }
    }).observe(${brain}, {subtree:true, childList:true})`);
    await tool("search", { query: "indigo compass" });
    await browser.wait(`matchMedia('(prefers-reduced-motion: reduce)').matches ? window.recallPulse === 'none' : window.recallPulse?.includes('continuum-pulse')`);
    await browser.wait(`!${brain}.querySelector('i')`);
    await browser.evaluate(`${brain}.click()`);
    await browser.wait(`document.body.innerText.includes('${count + 1} agent lookups this activation')`);
    await browser.wait(`!!document.querySelector('dialog[open] details summary')`);
    await browser.evaluate(`document.querySelector('dialog[open] details summary').click()`);
    await browser.wait(`document.querySelector('dialog[open] details').innerText.includes('Passage')`);
    assert.ok(
      await browser.evaluate(
        `Array.from(document.querySelectorAll('dialog[open] details a')).some(a=>a.getAttribute('href')===${JSON.stringify(citation.href)})`,
      ),
    );
    assert.deepEqual(browser.errors, []);
  }
  await permission.change({ enabled: false }, ctx);
  await waitForActivity(0);
  assert.equal(permission.total.value, 0);
  if (page) {
    await page.browser.wait(`!document.querySelector('dialog[open] details')`);
    await page.open("/");
  }
  await permission.change({ enabled: true }, ctx);
  assert.equal((await tool("explore", { ref, mode: "read" })).status, "invalid");
  const again = await tool("search", { query: "indigo compass" });
  const active = JSON.parse(again.reminders[0]).matches[0].ref;
  await waitForIdle();
  if (page) {
    await page.open(citation.href);
    await page.browser.wait(`document.body.innerText.includes("Indigo compass")`);
    assert.deepEqual(page.browser.errors, []);
    await page.browser.evaluate(
      `document.querySelector('button[data-continuum-recall]').click()`,
    );
    await page.browser.wait(`!!document.querySelector('dialog[open] input[type=search]')`);
    await page.browser.evaluate(
      `(()=>{const input=document.querySelector('dialog[open] input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'indigo | adjacent');input.dispatchEvent(new Event('input',{bubbles:true}));})()`,
    );
    await page.browser.wait(`document.body.innerText.includes('2 of 2 clues')`);
    assert.deepEqual(page.browser.errors, []);
    await page.open("/");
    await waitForIdle();
  }
  await server.host.root(
    async (c) => {
      const parent = await c.get(Workspace, { workspace: pi });
      await withTicks(parent, "move")!.archiveWorkspace({ workspace: session, archived: true }, c);
    },
    ctx,
    { principal: by },
  );
  assert.deepEqual((await tool("search", { query: "indigo compass" })).reminders, []);
  const denied = await tool("explore", { mode: "read", ref: active });
  assert.equal(denied.status, "unavailable");
  assert.deepEqual(denied.reminders, []);
  await person(server, { name: "Other", in: [target.workspace] }, ctx);
  assert.equal((await tool("search", { query: "indigo compass" })).status, "off");
  await waitForActivity(0);
  assert.equal(permission.total.value, 0);
  permission.release();
});

test("extract only displayed text, without model thinking or tool payloads", async () => {
  const { visible } = await import("../history.ts");
  const record = {
    id: 42,
    kind: "pi.assistant",
    model: [
      {
        role: "assistant",
        timestamp: 1,
        content: [
          { type: "thinking", thinking: "hidden" },
          { type: "toolCall", arguments: { text: "private" } },
          { type: "image", data: "private" },
          { type: "text", text: "Visible" },
        ],
      },
    ],
  };
  assert.deepEqual(visible(record), { entry: 42, role: "assistant", at: 1, text: "Visible" });
  assert.equal(visible({ ...record, kind: "pi.toolResult" }), undefined);
});
