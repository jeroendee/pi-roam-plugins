import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMemory, prefix, source } from "../memory.ts";

const good = "\n# Global memory\r\n\r\n## Writing\r\n- Use Dutch.\r\n";
function reply(body: string, status = 200, url = source) {
  return async (input: unknown, init?: RequestInit) => {
    assert.equal(input, source);
    assert.equal(init?.redirect, "manual");
    assert.ok(init?.signal);
    return Object.defineProperty(new Response(body, { status }), "url", { value: url });
  };
}

test("preserves the full document", async () => {
  assert.equal(await loadMemory(reply(good)), prefix + good);
});
for (const [reason, request] of [
  ["HTTP 302", reply(good, 302)],
  ["HTTP 503", reply(good, 503)],
  ["unexpected URL", reply(good, 200, source + "?other")],
  ["invalid Global memory", reply("wrong\n" + good)],
  ["invalid Global memory", reply("# Global memory\n## Empty\n### Heading")],
  ["invalid Global memory", reply("# Global memory\n- No heading")],
  ["exceeds", reply(good + "x".repeat(65536))],
  ["network", async () => { throw new Error("offline"); }],
] as const) {
  test(`instructs the agent to stop: ${reason}`, async () => {
    const result = await loadMemory(request);
    assert.match(result, /^Stop before substantive work/);
    assert.ok(result.includes(reason) && result.includes(source));
    assert.ok(!result.includes("Use Dutch"));
  });
}

for (const body of ["## Empty\n---", "## Empty\n<!-- note -->", "```md\n## Example\nUse Dutch.\n```", "## Empty\n~~~\nExample\n~~~", "<!--\n## Hidden\nUse Dutch.\n-->"]) {
  test(`rejects non-instructions: ${JSON.stringify(body)}`, async () => {
    assert.match(await loadMemory(reply(`# Global memory\n${body}`)), /^Stop before substantive work/);
  });
}
