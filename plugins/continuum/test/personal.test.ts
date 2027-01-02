import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import {
  owner,
  person,
  testHarness,
  testServer,
  TEST_MODEL_PROVIDER,
} from "@earendil-works/pi-roam/v1/testing";
import { MemoryMode, Permission } from "../recall.ts";
import { Grants } from "../grant.ts";
const root = fileURLToPath(new URL("../", import.meta.url));
async function wait(check: () => boolean) {
  for (let i = 0; i < 150; i++) {
    try {
      if (check()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 30));
  }
  assert.fail("Timed out: " + String(check));
}
test("automatic requires live private owner holds; preference and session pause survive restart", async (t) => {
  let server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  t.after(() => server.close(ctx));
  const make = async () => {
    const h = await testHarness(server, { plugins: [root] }, ctx);
    await h.close(ctx);
    return h;
  };
  const a = await make(),
    b = await make();
  const client = async () => server.client(await owner(server, ctx), ctx);
  const c = await client();
  const mode = c.hold(MyPreferences, { key: MemoryMode.name }, ctx);
  const hold = (c, s) => c.hold(Permission, { session: s.session }, ctx);
  const one = hold(c, a);
  await wait(() => one.privateHere.value);
  assert.equal(one.mode.value, "manual");
  assert.equal(one.enabled.value, false);
  await mode.set({ version: 1, value: "automatic" }, ctx);
  await wait(() => one.enabled.value);
  const another = await client(),
    second = hold(another, b),
    same = hold(another, a);
  await wait(() => second.enabled.value && same.enabled.value);
  one.release();
  await same.pause({ paused: true }, ctx);
  await wait(() => same.paused.value && !same.enabled.value);
  assert.equal(second.enabled.value, true);
  await assert.rejects(same.change({ enabled: true }, ctx));
  const guest = await server.client(await person(server, { name: "Visitor" }, ctx), ctx);
  const denied = hold(guest, b);
  await assert.rejects(denied.pause({ paused: false }, ctx));
  denied.release();
  await mode.set({ version: 1, value: "off" }, ctx);
  await wait(() => !second.enabled.value && same.mode.value === "off");
  await assert.rejects(second.change({ enabled: true }, ctx));
  await mode.set({ version: 1, value: "automatic" }, ctx);
  await wait(() => second.enabled.value && same.mode.value === "automatic");
  assert.equal(same.enabled.value, false);
  same.release();
  second.release();
  mode.release();
  server = await server.restart(ctx);
  const again = await client(),
    paused = hold(again, a),
    active = hold(again, b);
  await wait(() => active.enabled.value && paused.paused.value);
  assert.equal(paused.enabled.value, false);
  await paused.pause({ paused: false }, ctx);
  await wait(() => paused.enabled.value);
  await person(server, { name: "Other", in: [a.workspace] }, ctx);
  await wait(() => !paused.enabled.value && !paused.privateHere.value);
  assert.equal(active.enabled.value, true);
  const stop = again.hold(MyPreferences, { key: MemoryMode.name }, ctx);
  await stop.set({ version: 1, value: "manual" }, ctx);
  await wait(() => !active.enabled.value);
  paused.release();
  active.release();
  stop.release();
});
test("automatic reconnection retains allowance, revokes handles and keeps concurrent attempts bounded", async () => {
  let now = 0;
  const grants = new Grants(() => now);
  const activate = () =>
    grants.enable(
      "dest",
      async () => [
        {
          session: "a",
          conversation: "1",
          entry: 4,
          role: "user",
          messageAt: 1,
          place: { title: "topic" },
          snippet: "test",
        },
      ],
      () => true,
      async () => [],
      "owner",
      true,
    );
  const ask = (who = "owner") => grants.lookup("dest", { query: "test" }, {}, who);
  const revoke = activate();
  assert.equal((await ask("other")).status, "off");
  const a = await ask();
  const ref = JSON.parse(a.reminders[0]).matches[0].ref;
  const pending = ask();
  revoke();
  activate();
  assert.equal((await ask()).status, "limited");
  assert.equal((await pending).status, "off");
  assert.equal((await grants.lookup("dest", { mode: "read", ref }, {}, "owner")).status, "invalid");
  for (let n = 0; n < 58; n++) assert.equal((await ask()).status, "ready");
  assert.equal((await ask()).status, "limited");
  now = 3600001;
  assert.equal((await ask()).remaining, a.remaining);
});
