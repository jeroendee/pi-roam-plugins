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
  owner,
  person,
  testModelProvider,
  TEST_MODEL_PROVIDER,
  testHarness,
  testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { Permission } from "../recall.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const indexer = fileURLToPath(
  new URL("../../../plugins/search/", import.meta.resolve("@earendil-works/pi-roam/v1/search")),
);
test("owner delegates to one session only, then revokes", async (t) => {
  const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  t.after(() => server.close(ctx));
  const source = await testHarness(server, { plugins: [root, indexer] }, ctx);
  const target = await testHarness(server, { plugins: [root, indexer] }, ctx);
  t.after(() => Promise.all([source.close(ctx), target.close(ctx)]));
  const by = await owner(server, ctx);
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
  const full = "Violet lighthouse: we deferred the move to avoid downtime.";
  await server.host.root(
    async (c) => {
      const feed = await c.get(AgentConversation, { session, conversation: ROOT_MAIN });
      await withTicks(feed, "send")!.submit({ parts: [full], whenBusy: "steer", requestId: uuidv7() }, c);
    },
    ctx,
    { principal: by },
  );
  async function ask(h: typeof target) {
    h.respond([
      fauxAssistantMessage(
        [
          fauxToolCall("codemode", {
            code: 'return await tools.local__continuum__memory__search({query:"violet lighthouse"});',
          }),
        ],
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage([fauxText("Done.")]),
    ]);
    assert.equal(
      (await h.ask(h === source ? "Unrelated" : "Violet lighthouse: destination only", ctx)).status,
      "done",
    );
    return h.results().at(-1)!.text;
  }
  const params = { session: target.session };
  const guest = await server.client(await person(server, { name: "Visitor" }, ctx), ctx);
  const refused = await guest.hold(Permission, params, ctx);
  await assert.rejects(async () => refused.change({ enabled: true }, ctx));
  refused.release();
  const client = await server.client(await owner(server, ctx), ctx);
  const permission = await client.hold(Permission, params, ctx);
  assert.match(await ask(target), /"status":"off"/);
  await permission.change({ enabled: true }, ctx);
  assert.match(await ask(source), /"status":"off"/);
  let answer = await ask(target);
  for (let i = 0; i < 8 && !answer.includes("avoid downtime"); i++) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    answer = await ask(target);
  }
  assert.match(answer, /avoid downtime/);
  assert.doesNotMatch(answer, /destination only/);
  await permission.change({ enabled: false }, ctx);
  assert.match(await ask(target), /"status":"off"/);
  await permission.change({ enabled: true }, ctx);
  const second = client.hold(Permission, params, ctx);
  second.release();
  assert.match(await ask(target), /avoid downtime/);
  permission.release();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.match(await ask(target), /"status":"off"/);
});
