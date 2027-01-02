import { test } from "node:test";
import assert from "node:assert/strict";
import { Grants } from "../grant.ts";
import { recent, badgeText } from "../activity.ts";

const hit = {
  session: "source",
  conversation: "1",
  entry: 4,
  role: "user",
  messageAt: 1,
  place: { title: "Project" },
  snippet: "private contents",
};
test("agent activity is bounded, separate from returned text and measured at disclosure", async () => {
  let rows = [];
  const grants = new Grants(() => 3000);
  const collect = (event) => {
    rows = recent(rows, event);
  };
  grants.enable(
    "target",
    async (q) => (q === "empty" ? [] : [hit]),
    () => true,
    async () => ["🌜"],
    "owner",
    false,
    collect,
  );
  const ask = (args, who = "owner") => grants.lookup("target", args, {}, who);
  await ask({ query: "search" }, "other");
  await ask({ query: "!" });
  assert.deepEqual(rows, []);
  const found = await ask({ query: "private query", format: "hint" });
  const ref = JSON.parse(found.reminders[0]).matches[0].ref;
  assert.equal(rows[0].units, found.reminders[0].length);
  assert.equal(rows[0].at, 3000);
  assert.ok(rows[0].ms >= 0);
  assert.deepEqual(rows[0].sources, [{ session: "source", conversation: "1", entry: 4, title: "Project" }]);
  assert.ok(!JSON.stringify(rows).includes(ref));
  assert.doesNotMatch(JSON.stringify(rows), /private/);
  assert.ok(!("activity" in found));
  await ask({ ref, mode: "read" });
  assert.equal(rows[0].units, 2);
  for (let i = 0; i < 9; i++) await ask({ query: "empty" });
  assert.equal(rows.length, 10);
  assert.equal(rows.at(-1).kind, "read");
  assert.equal(rows[0].units, 0);
  assert.deepEqual(rows[0].sources, []);
});
test("revoked, unavailable and over-budget responses cannot publish activity", async () => {
  const events = [];
  const grants = new Grants();
  const activate = () =>
    grants.enable(
      "target",
      async (q) => {
        if (q === "failure") throw new Error("test");
        return [hit];
      },
      () => true,
      async () => ["z".repeat(48001)],
      "owner",
      false,
      (e) => events.push(e),
    );
  const ask = (args) => grants.lookup("target", args, {}, "owner");
  const revoke = activate();
  const pending = ask({ query: "test" });
  revoke();
  activate();
  assert.equal((await pending).status, "off");
  assert.equal((await ask({ query: "failure" })).status, "unavailable");
  assert.deepEqual(events, []);
  const ref = JSON.parse((await ask({ query: "test" })).reminders[0]).matches[0].ref;
  assert.equal((await ask({ mode: "read", ref })).status, "limited");
  assert.equal(events.length, 1);
});

test("only badge display is capped", () => {
  assert.deepEqual([0, 1, 123, 999, 1000, 9999].map(badgeText), ["", "1", "123", "999", "999+", "999+"]);
});

test("progress brackets admitted lookups, including failures", async () => {
  const grants = new Grants();
  const events = [];
  grants.enable("target", async (q) => {
    assert.equal(events.at(-1), true);
    if (q === "fail") throw Error();
    return [];
  }, () => true, async () => [], "owner", false, () => events.push("count"), busy => events.push(busy));
  for (const query of ["!", "empty", "fail"]) await grants.lookup("target", { query }, {}, "owner");
  assert.deepEqual(events, [true, "count", false, true, false]);
});
