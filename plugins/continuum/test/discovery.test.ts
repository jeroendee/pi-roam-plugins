import { test } from "node:test";
import assert from "node:assert/strict";
import { clues, discover, passage } from "../discovery.ts";
import { Grants } from "../grant.ts";

const hit = (session, entry, minute = 0, conversation = "1") => ({
  session,
  entry,
  conversation,
  messageAt: minute * 60000,
  place: { title: "title" },
  snippet: "quote",
  role: "assistant",
});

test("clues ignore repetition and reject malformed input", () => {
  assert.deepEqual(clues("Blue light | light BLUE | green"), ["Blue light", "green"]);
  assert.deepEqual(clues("abc\\|def | green"), ["abc def", "green"]);
  for (const s of ["one|", "one|   |two", "one|two|three|four", "one|ab", "***", "\u0301\u0301\u0301"])
    assert.deepEqual(clues(s), []);
});
test("different messages bridge clues, not distant windows, other branches or repetition", () => {
  const leads = discover([
    {
      clue: "blue",
      hits: [hit("new", 1, 80), hit("a", 1), hit("a", 2), hit("a", 3), hit("b", 1), hit("c", 1)],
    },
    { clue: "green", hits: [hit("b", 2, 21), hit("a", 4, 20), hit("c", 2, 1, "2")] },
    { clue: "amber", hits: [hit("a", 4, 20)] },
  ]);
  assert.deepEqual(leads[0].matched, ["blue", "green", "amber"]);
  assert.deepEqual(
    leads[0].group.map((h) => h.entry),
    [1, 4],
  );
  assert.equal(leads.length, 6);
  assert.ok(leads.slice(1).every((row) => row.matched.length === 1));
});
test("literal nonoverlapping passage offsets survive case folding and emoji boundaries", () => {
  const text = "İ🌙" + "a".repeat(259) + "[a.]" + "b".repeat(259) + "🌙[A.]";
  const first = passage(text, "[A.]", 0);
  assert.equal(first.matchAt, text.indexOf("["));
  assert.ok(first.text.startsWith("🌙") && first.text.endsWith("🌙"));
  assert.equal(first.text, text.slice(first.offset, first.offset + first.text.length));
  const next = passage(text, "[a.]", first.next);
  assert.equal(next.next, null);
  assert.equal(next.matchAt, text.lastIndexOf("["));
  assert.equal(passage(text, ".*?", 0).found, false);
  assert.equal(passage("Abc", "abc", 0).matchAt, 0);
});
test("regrant during discovery discards earlier results and stops before third search", async () => {
  const g = new Grants();
  let calls = 0;
  const enable = () =>
    g.enable(
      "target",
      async () => {
        if (++calls === 2) {
          revoke();
          enable();
        }
        return [hit("a", 1)];
      },
      () => true,
      async () => [],
    );
  const revoke = enable();
  assert.deepEqual(await g.lookup("target", { query: "one|two|three" }, {}), {
    status: "off",
    reminders: [],
  });
  assert.equal(calls, 2);
});
test("charge each distinct clue, refuse partial searches, exclude current session", async () => {
  const g = new Grants();
  let calls = 0;
  g.enable(
    "target",
    async () => {
      calls++;
      return calls <= 2 ? [hit("a", 1), hit("target", 3)] : [];
    },
    () => true,
    async () => [],
  );
  const ask = (query) => g.lookup("target", { query }, {});
  const r = await ask("one|two|one");
  assert.equal(r.reminders.length, 1);
  assert.equal(JSON.parse(r.reminders[0]).matches.length, 1);
  assert.equal(r.remaining, 48000 - r.reminders[0].length);
  for (let n = 0; n < 19; n++) await ask("one|two|three");
  assert.equal((await ask("one|two")).status, "limited");
  assert.equal(calls, 59);
  assert.equal((await ask("one")).status, "ready");
});
test("slide across boundaries; explicit fresh ordering surfaces unseen single-clue leads", async () => {
  const first = discover([
    { clue: "one", hits: [hit("a", 1), hit("a", 2, 19)] },
    { clue: "two", hits: [hit("a", 3, 21)] },
  ])[0];
  assert.deepEqual(
    first.group.map((h) => h.entry),
    [2, 3],
  );
  assert.equal(passage("🌙abc", "🌙abc", 1).found, false);
  const g = new Grants();
  g.enable(
    "target",
    async (clue) => (clue === "one" ? ["a", "b", "c", "d"] : ["a", "b", "c"]).map((s) => hit(s, 1)),
    () => true,
    async () => [],
  );
  const ask = () => g.lookup("target", { query: "one|two" }, {});
  assert.equal((await ask()).reminders.length, 3);
  assert.ok((await ask()).reminders.every((item) => JSON.parse(item).matched.length === 2));
  const fresh = await g.lookup("target", { query: "one|two", order: "fresh" }, {});
  assert.equal(JSON.parse(fresh.reminders[0]).session, "d");
});
