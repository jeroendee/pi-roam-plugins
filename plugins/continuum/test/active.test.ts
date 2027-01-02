import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BACKGROUND_CONTEXT as ctx,
  type PluginName,
  sessionOf,
  withTicks,
  uuidv7,
} from "@earendil-works/pi-roam/v1";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { INPUT_ENTRY } from "@earendil-works/pi-roam/v1/harness";
import {
  owner,
  TEST_MODEL_PROVIDER,
  testHarness,
  testModelProvider,
  testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { MemoryMode, Permission, type Result } from "../recall.ts";
import { guarded } from "../worker.ts";

const off = { status: "off", reminders: [] };
const ready: Result = { status: "ready", reminders: ["private"] };
const direct = { kind: INPUT_ENTRY, data: { author: { kind: "person", person: "owner" } } };
const plugin = { kind: INPUT_ENTRY, data: { author: { kind: "plugin" } } };
const entries: Record<string, unknown> = {
  a: direct,
  b: direct,
  plugin,
  drawn: { kind: "custom", data: { ...direct.data, harness: "drawn", drawn: {} } },
  guest: { kind: INPUT_ENTRY, data: { author: { kind: "person", person: "guest" } } },
};
function fixture(inputs: string[]) {
  const run = { inputs, first: 1, taskId: 2 };
  const tx = {
    doc: () => ({ run }),
    submission: (id: string) => ({ type: "input", status: "placed", conversationId: 1, entry: id }),
    entry: (id: string) => entries[id],
  };
  const api = { conversationId: 1, commit: (read: (tx: unknown) => unknown) => read(tx) };
  return { run, api: api as unknown as Parameters<typeof guarded>[0] };
}

test("only direct inputs from a single person can start a request", async () => {
  for (const ids of [[], ["drawn"], ["unknown"], ["plugin"], ["a", "plugin"], ["a", "guest"]]) {
    assert.deepEqual(await guarded(fixture(ids).api, ctx, async () => assert.fail("sent request")), off);
  }
  assert.deepEqual(
    await guarded(fixture(["a", "b"]).api, ctx, async (person) => {
      assert.equal(person, "owner");
      return ready;
    }),
    ready,
  );
});

test("changed run or inputs suppress an in-flight reply", async () => {
  for (const change of [{ first: 3 }, { taskId: 4 }, { inputs: ["b"] }, { inputs: ["a", "plugin"] }]) {
    const { api, run } = fixture(["a"]);
    assert.deepEqual(
      await guarded(api, ctx, async () => {
        Object.assign(run, change);
        return ready;
      }),
      off,
    );
  }
});

const root = fileURLToPath(new URL("../", import.meta.url));
test("plugin cannot search or use live owner references in an authorized session", async (t) => {
  const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  const by = await owner(server, ctx);
  const target = await testHarness(server, { plugins: [root] }, ctx);
  t.after(async () => {
    try {
      await target.close(ctx);
    } finally {
      await server.close(ctx);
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
        input: { model: { provider, model: "faux-1" as ModelId, thinking: "off" }, location: null },
      },
      c,
    );
    return sessionOf(made.workspace);
  }, ctx);
  const client = await server.client(by, ctx);
  const permission = client.hold(Permission, { session: target.session }, ctx);
  const pref = client.hold(MyPreferences, { key: MemoryMode.name }, ctx);
  await pref.set({ version: 1, value: "automatic" }, ctx);
  for (let n = 0; n < 100 && !permission.enabled.value; n++) await new Promise((r) => setTimeout(r, 25));
  assert.equal(permission.enabled.value, true);
  const full = "Amber compass: synthetic canary.";
  await server.host.root(
    async (c) => {
      const feed = await c.get(AgentConversation, { session, conversation: ROOT_MAIN });
      await withTicks(feed, "send")!.submit({ parts: [full], whenBusy: "steer", requestId: uuidv7() }, c);
    },
    ctx,
    { principal: by },
  );
  async function call(tool: string, args: object, fromPlugin = false): Promise<Result> {
    const code = `return await tools.local__continuum__memory__${tool}(${JSON.stringify(args)})`;
    target.respond([
      fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
      fauxAssistantMessage([fauxText("Done.")]),
    ]);
    const previous = target.results().length;
    if (fromPlugin) {
      const open = await target.harness(ctx);
      const id = await open.submit(
        undefined,
        {
          author: { kind: "plugin", plugin: "local.probe" as PluginName, name: "Probe" },
          text: "Synthetic plugin input",
          requestId: uuidv7(),
        },
        ctx,
      );
      const submission = await open.durable.submission(id, ctx);
      assert.ok(submission);
      assert.equal((await submission.wait(ctx)).status, "done");
    } else {
      assert.equal((await target.ask("Check", ctx)).status, "done");
    }
    const results = target.results();
    assert.equal(results.length, previous + 1);
    const text = results.at(-1)!.text;
    return JSON.parse(text.slice(text.lastIndexOf("Output:\n") + 8));
  }
  const initial = await call("search", { query: "violet lighthouse" });
  assert.equal(initial.status, "ready");
  assert.doesNotMatch(initial.reminders.join(), /synthetic canary/);
  const query = { query: "amber compass" };
  assert.deepEqual(await call("search", query, true), off);
  let found = await call("search", query);
  for (let n = 0; n < 10 && !found.reminders.length; n++) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    found = await call("search", query);
  }
  assert.match(found.reminders.join(), /synthetic canary/);
  const read = { ref: JSON.parse(found.reminders[0]!).matches[0].ref, mode: "read" };
  assert.deepEqual(await call("explore", read, true), off);
  assert.match((await call("explore", read)).reminders.join(), /synthetic canary/);
  assert.ok(permission.activity.value.some((row) => row.kind === "read"));
  await permission.pause({ paused: true }, ctx);
  for (let n = 0; n < 100 && permission.enabled.value; n++) await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(await call("search", query), off);
  assert.deepEqual(permission.activity.value, []);
  await permission.pause({ paused: false }, ctx);
  for (let n = 0; n < 100 && !permission.enabled.value; n++) await new Promise((r) => setTimeout(r, 25));
  assert.equal((await call("explore", read)).status, "invalid");
  assert.match((await call("search", query)).reminders.join(), /synthetic canary/);
  permission.release();
  pref.release();
});
