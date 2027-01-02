import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { CODEMODE_TOOL_NAME, fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { testHarness, testServer, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import { awareness } from "../worker.ts";
import { Grants } from "../grant.ts";
const root = fileURLToPath(new URL("../", import.meta.url));

test("no cue without Code Mode and callable recall", async () => {
  const render = (tools, callable) => awareness.render({ agent: { tools, callable } }, ctx);
  const code = [{ name: CODEMODE_TOOL_NAME }],
    recall = [{ name: "local__continuum__memory__search" }];
  assert.equal(await render([], recall), undefined);
  assert.equal(await render(code, []), undefined);
  assert.match(await render(code, recall), /Skip self-contained tasks/);
});
test("a short, stable native section reaches the model without a lookup", async (t) => {
  const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  t.after(() => server.close(ctx));
  const h = await testHarness(server, { plugins: [root] }, ctx);
  t.after(() => h.close(ctx));
  let first;
  for (const question of ["Should we publish every draft?", "What is 4 + 7?"]) {
    let copies = 0;
    h.respond([
      (request) => {
        copies = request.messages.filter(
          (m) => m.role === "system" && m.sections?.["memory-awareness"],
        ).length;
        return fauxAssistantMessage([fauxText("ok")]);
      },
    ]);
    assert.equal((await h.ask(question, ctx)).status, "done");
    assert.equal(copies, 1);
    const cue = h.sections().get("memory-awareness");
    assert.match(cue, /If enabled/);
    assert.ok(cue.length < 260);
    first ??= cue;
    assert.equal(cue, first);
    assert.deepEqual(h.results(), []);
  }
  t.diagnostic(`Tagged cue: ${first.length} UTF-16 units`);
});
function fixture() {
  const g = new Grants();
  let calls = 0;
  const stop = g.enable(
    "dest",
    async (clue) => {
      calls++;
      return ["alpha", "beta", "gamma"].map((session, i) => ({
        session,
        conversation: "1",
        entry: clue === "export" ? 1 : 2,
        messageAt: 1000 + i,
        role: clue === "export" ? "assistant" : "user",
        place: { title: `Project ${session} — export` },
        snippet: (clue === "export"
          ? "Export as CSV? An earlier suggestion, not a decision. "
          : "No, use JSON Lines for nested fields. "
        ).repeat(4),
      }));
    },
    () => true,
    async (a) => [String(a.entry)],
    "owner",
  );
  return { ask: (args, person = "owner") => g.lookup("dest", args, ctx, person), stop, count: () => calls };
}
test("fixed candidate comparison: compact hints preserve roles, references, scope and cost accounting", async (t) => {
  const query = "export | fields";
  const a = fixture(),
    b = fixture();
  const full = await a.ask({ query });
  const hint = await b.ask({ query, format: "hint" });
  assert.equal(a.count(), 2);
  assert.equal(b.count(), 2);
  const size = (r) => JSON.stringify(r).length;
  t.diagnostic(`Full result ${size(full)}, hint result ${size(hint)} UTF-16 units (3 groups, 6 matches)`);
  assert.equal(hint.reminders.length, 3);
  assert.ok(size(hint) < size(full) * 0.75);
  assert.equal(hint.remaining, 48000 - hint.reminders.join("").length);
  const item = JSON.parse(hint.reminders[0]);
  assert.equal(item.clues, 2);
  assert.equal(item.historical, true);
  assert.deepEqual(
    item.matches.map((m) => m.role),
    ["assistant", "user"],
  );
  assert.ok(!("session" in item));
  const ref = item.matches[1].ref;
  assert.equal((await b.ask({ query, format: "hint" }, "other")).status, "off");
  assert.deepEqual((await b.ask({ mode: "read", ref })).reminders, ["2"]);
  b.stop();
  assert.equal((await b.ask({ mode: "read", ref })).status, "off");
});
test("oversize disclosure does not hide unseen hits in a smaller follow-up", async () => {
  const g = new Grants();
  let fill = 0;
  const hit = (entry) => ({
    session: "s" + entry,
    conversation: "1",
    entry,
    role: "user",
    messageAt: entry,
    place: { title: `item${entry}` },
    snippet: "z".repeat(320),
  });
  g.enable(
    "d",
    async (q) => (q === "initial" ? [hit(2)] : q === "huge" ? [hit(1)] : [hit(2), hit(1)]),
    () => true,
    async () => ["x".repeat(fill)],
  );
  const ask = (args) => g.lookup("d", args, ctx);
  const base = await ask({ query: "initial" });
  fill = base.remaining - 475;
  const ref = JSON.parse(base.reminders[0]).matches[0].ref;
  assert.equal((await ask({ mode: "read", ref })).remaining, 475);
  assert.equal((await ask({ query: "huge" })).status, "limited");
  const compact = await ask({ query: "both", format: "hint" });
  assert.equal(compact.status, "ready");
  assert.equal(JSON.parse(compact.reminders[0]).title, "item1");
});
