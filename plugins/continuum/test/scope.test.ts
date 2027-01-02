import assert from "node:assert/strict";
import { test } from "node:test";
import { INPUT_ENTRY } from "@earendil-works/pi-roam/v1/harness";
import { inspect, verify } from "../history.ts";
import { scoped } from "../scope.ts";

const owner = "owner";
const text = (text: string) => ({ type: "text", text });
function input(id: number, person = owner, kind = "person") {
  return {
    id,
    conversationId: 1,
    kind: INPUT_ENTRY,
    data: { author: { kind, person } },
    model: [
      {
        role: "user",
        timestamp: id,
        content: [text("secret sender"), text(person === owner ? "my original words" : "secret")],
      },
    ],
  };
}
function reply(id: number, words = "reply") {
  return {
    id,
    conversationId: 1,
    kind: "pi.assistant",
    model: [{ role: "assistant", stopReason: "stop", timestamp: id, content: [text(words)] }],
  };
}
const hit = (entry: number, role = "user") => ({
  entry,
  role,
  messageAt: entry,
  session: "s",
  conversation: "1",
  place: { title: "authorized" },
  snippet: "…original…",
});

function fixture(rows, granted = new Set(["read"]), onRead = () => {}) {
  const counts = { gets: 0, releases: 0 };
  const ctx = {
    async get() {
      counts.gets++;
      return {
        granted,
        state: { value: { kind: "live" } },
        release() {
          counts.releases++;
        },
        async entries({ minEntry = 1, maxEntry = Infinity, order, limit }) {
          onRead();
          const all = rows.filter((r) => r.id >= minEntry && r.id <= maxEntry);
          return {
            items: order === "ascending" ? all.slice(0, limit) : all.slice(-limit),
            more: all.length > limit,
          };
        },
      };
    },
  };
  return { ctx, counts };
}

test("raw mixed inputs block replies in either order; only exact owner messages remain", () => {
  for (const foreign of [
    input(2, "other"),
    input(2, owner, "plugin"),
    input(2, owner, "agent"),
    input(2, owner, "unknown"),
    { ...input(2), data: undefined },
    { ...input(2), kind: "pi.user" },
    { ...input(2), kind: "widget", data: { ...input(2).data, harness: "drawn" } },
    { ...input(2), conversationId: 2 },
    { ...input(2), model: [] },
  ]) {
    for (const batch of [
      [input(1), foreign],
      [foreign, input(3)],
    ]) {
      const items = scoped([...batch, reply(4, "secret"), input(5), reply(6)], "1", owner, true);
      assert.deepEqual(
        items.map((i) => i.text),
        ["my original words", "my original words", "reply"],
      );
    }
  }
});

test("cut history, chat and tool continuations cannot establish a reply; strip digest and expansions", () => {
  const row = input(1);
  row.data.chat = { messages: 1 };
  row.data.mentions = [{ blocks: 1 }];
  row.model[0].content.splice(1, 0, text("secret chat"));
  row.model[0].content.push(text("secret mention"));
  assert.deepEqual(
    scoped([row, reply(2)], "1", owner, true).map((i) => i.text),
    ["my original words"],
  );
  assert.deepEqual(
    scoped([input(1), reply(2)], "1", owner, false).map((i) => i.entry),
    [1],
  );
  assert.deepEqual(
    scoped(
      [input(1), reply(2), { id: 3, conversationId: 1, kind: "pi.tool-result" }, reply(4)],
      "1",
      owner,
      true,
    ).map((i) => i.entry),
    [1, 2],
  );
});

const rows = [
  input(1, "other"),
  reply(2, "secret"),
  input(3),
  reply(4),
  input(5, "other", "plugin"),
  reply(6, "secret"),
];
test("verify fresh references, role/time, snippet and metadata in hit order", async () => {
  const { ctx, counts } = fixture(rows);
  const hits = [
    hit(1),
    hit(2, "assistant"),
    hit(3),
    hit(4, "assistant"),
    hit(5),
    hit(6, "assistant"),
    hit(7),
    hit(3, "assistant"),
    { ...hit(3), messageAt: 10 },
  ];
  assert.deepEqual(await verify(hits, owner, ctx, () => true), [
    hit(3),
    { ...hit(4, "assistant"), snippet: "reply" },
  ]);
  assert.deepEqual(counts, { gets: hits.length, releases: hits.length });
});
test("deny absent or revoked read permission and withdrawn grant", async () => {
  for (const mode of ["absent", "revoked", "withdrawn"]) {
    let live = true;
    const granted = new Set(mode === "absent" ? [] : ["read"]);
    const { ctx, counts } = fixture(rows, granted, () => {
      if (mode === "revoked") granted.clear();
      else live = false;
    });
    assert.deepEqual(await verify([hit(3)], owner, ctx, () => live), []);
    assert.equal(counts.releases, 1);
  }
});
test("all historical modes scope focus and samples and label provenance", async () => {
  const { ctx } = fixture(rows);
  for (const mode of ["read", "cite", "around", "session", "passage"]) {
    const request = { mode, query: "original" };
    await assert.rejects(inspect(hit(2, "assistant"), request, ctx, owner));
    const [json] = await inspect(hit(3), request, ctx, owner);
    assert.doesNotMatch(json, /secret/);
    const item = JSON.parse(json);
    assert.equal(item.provenance, "owner");
    if (mode === "around" || mode === "session")
      assert.deepEqual(
        item.messages.map((m) => [m.entry, m.provenance]),
        [
          [3, "owner"],
          [4, "assistant-reply"],
        ],
      );
  }
});
test("follow owner through matching tool results but never copy payloads or cross foreign input", () => {
  const tool = {
    ...reply(2),
    model: [{ role: "assistant", content: [{ type: "toolCall", id: "id" }], stopReason: "toolUse" }],
  };
  const result = {
    id: 3,
    conversationId: 1,
    kind: "pi.tool-result",
    model: [{ role: "toolResult", toolCallId: "id", content: [text("secret tool")] }],
  };
  const read = (items) => scoped([input(1), tool, ...items, reply(5)], "1", owner, true).map((i) => i.entry);
  assert.deepEqual(read([result]), [1, 5]);
  assert.deepEqual(read([]), [1]);
  assert.deepEqual(read([result, input(4, "app", "plugin")]), [1]);
  assert.deepEqual(read([{ ...result, model: [{ role: "toolResult", toolCallId: "other" }] }]), [1]);
});
test("revocation while reading the focus prevents additional context reads", async () => {
  let calls = 0;
  const { ctx } = fixture(rows, new Set(["read"]), () => {
    calls++;
  });
  await assert.rejects(inspect(hit(3), { mode: "session" }, ctx, owner, () => calls === 0));
  assert.equal(calls, 1);
});
