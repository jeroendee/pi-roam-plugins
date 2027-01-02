import assert from "node:assert/strict";
import { test } from "node:test";
import { Grants } from "../grant.ts";

const live = () => true;
const empty = async () => [];

test("off and re-enable cannot revive a running search or reuse an old revoker", async () => {
  const grants = new Grants();
  const search = () => grants.lookup("target", "hello", {});
  const revoke = grants.enable("target", empty, live);
  assert.throws(() => grants.enable("target", empty, live));
  const pending = search();
  revoke();
  grants.enable("target", empty, live);
  revoke();
  assert.deepEqual(await pending, { status: "off", reminders: [] });
  assert.equal((await search()).status, "ready");
});

test("bound searches even with concurrent calls; reject punctuation and stale permissions", async () => {
  const grants = new Grants();
  let active = true;
  let calls = 0;
  grants.enable("target", async query => { calls++; assert.equal(query, "one two"); return []; }, () => active);
  for (const q of ["", "a b", "***", "x".repeat(121)]) assert.equal((await grants.lookup("target", q, {})).status, "invalid");
  const search = () => grants.lookup("target", "one + two", {});
  const pending = Array.from({ length: 20 }, search);
  const extra = search();
  active = false;
  assert.equal((await extra).status, "limited");
  assert.ok((await Promise.all(pending)).every(result => result.status === "off"));
  assert.equal(calls, 20);
});

test("search errors don't expose service details", async () => {
  const grants = new Grants();
  grants.enable("target", async () => { throw new Error("private"); }, live);
  assert.deepEqual(await grants.lookup("target", "hello", {}), { status: "unavailable", reminders: [] });
});
