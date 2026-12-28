import assert from "node:assert/strict";
import test from "node:test";
import { machines } from "../discovery.ts";

const peer = { HostName: "box", TailscaleIPs: ["100.64.0.2"], Online: true, sshHostKeys: ["ssh-ed25519 YWJj"] };
test("only Tailnet addresses and pinned SSH hosts", () => {
	const result = machines({
		BackendState: "Running",
		Peer: {
			a: peer,
			b: { ...peer, TailscaleIPs: ["127.0.0.1"] },
			c: { ...peer, sshHostKeys: [] },
			d: { ...peer, sshHostKeys: ["ssh-ed25519 YWJj\nother"] },
		},
	});
	assert.equal(result.length, 1);
	assert.equal(result[0]?.fingerprint, "SHA256:ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0");
});
test("closed when logged out", () => assert.throws(() => machines({ BackendState: "Stopped" })));
