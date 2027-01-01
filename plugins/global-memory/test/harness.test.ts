import assert from "node:assert/strict";
import { channel } from "node:diagnostics_channel";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { TEST_MODEL_PROVIDER, testHarness, testServer } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { source, prefix } from "../memory.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
test("the model sees the complete live source on both turns", async t => {
  const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  const h = await testHarness(server, { plugins: [root] }, ctx);
  t.after(async () => { try { await h.close(ctx); } finally { await server.close(ctx); } });
  const response = await fetch(source, { redirect: "error" });
  assert.equal(response.status, 200);
  const expected = `<global-memory>\n${prefix}${await response.text()}\n</global-memory>`;
  const requests = channel("undici:request:create");
  let count = 0;
  function observe(event: unknown) {
    const { request } = event as { request: { origin: string; path: string } };
    if (request.origin + request.path === source) count++;
  }
  requests.subscribe(observe);
  t.after(() => { requests.unsubscribe(observe); });
  for (const message of ["First", "Second"]) {
    h.respond([fauxAssistantMessage([fauxText("OK")])]);
    assert.equal((await h.ask(message, ctx)).status, "done");
    assert.equal(h.sections().get("global-memory"), expected);
    assert.equal(count, 1, "one worker request across both turns");
  }
});
