import assert from "node:assert/strict";
import { test } from "node:test";
import { Grants } from "../grant.ts";

const live = () => true;
const empty = async () => [];

test("off and re-enable cannot revive a running search or reuse an old revoker", async () => {
  const grants = new Grants();
  const search = () => grants.lookup("target", { query: "hello" }, {});
  const revoke = grants.enable("target", empty, live, empty);
  assert.throws(() => grants.enable("target", empty, live, empty));
  const pending = search();
  revoke();
  grants.enable("target", empty, live, empty);
  revoke();
  assert.deepEqual(await pending, { status: "off", reminders: [] });
  assert.equal((await search()).status, "ready");
});

test("bound searches even with concurrent calls; reject punctuation and stale permissions", async () => {
  const grants = new Grants();
  let active = true;
  let calls = 0;
  grants.enable(
    "target",
    async (query) => {
      calls++;
      assert.equal(query, "one two");
      return [];
    },
    () => active,
    empty,
  );
  for (const q of ["", "a b", "***", "x".repeat(121)])
    assert.equal((await grants.lookup("target", { query: q }, {})).status, "invalid");
  const search = () => grants.lookup("target", { query: "one + two" }, {});
  const pending = search();
  const extra = search();
  active = false;
  assert.equal((await extra).status, "limited");
  assert.equal((await pending).status, "off");
  active = true;
  for (let n = 0; n < 59; n++) assert.equal((await search()).status, "ready");
  assert.equal((await search()).status, "limited");
  assert.equal(calls, 60);
});

test("search errors don't expose service details", async () => {
  const grants = new Grants();
  grants.enable(
    "target",
    async () => {
      throw new Error("private");
    },
    live,
    empty,
  );
  assert.deepEqual(await grants.lookup("target", { query: "hello" }, {}), {
    status: "unavailable",
    reminders: [],
  });
});

test("pending reads cannot outlive revocation; output cannot exceed the remaining budget", async () => {
  const grants = new Grants();
  const search = async () => [
    {
      session: "source",
      conversation: "1",
      entry: 1,
      role: "user",
      messageAt: 1,
      place: { title: "topic" },
      snippet: "hello",
    },
  ];
  async function activate() {
    const revoke = grants.enable("target", search, live, async () => ["x".repeat(5000)]);
    const hits = await grants.lookup("target", { query: "hello" }, {});
    const { ref } = JSON.parse(hits.reminders[0]).matches[0];
    const read = () => grants.lookup("target", { mode: "read", ref }, {});
    return { read, revoke };
  }
  const first = await activate();
  const pending = first.read();
  first.revoke();
  const second = await activate();
  assert.equal((await pending).status, "off");
  assert.equal((await first.read()).status, "invalid");
  for (let n = 0; n < 9; n++) assert.equal((await second.read()).status, "ready");
  assert.deepEqual(await second.read(), { status: "limited", reminders: [] });
});
