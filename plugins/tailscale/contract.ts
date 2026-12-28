import { admin, arr, bool, method, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { tailscalePlugin } from "./plugin.ts";

const Peer = obj({ name: str(), ip: str(), online: bool(), fingerprint: str() });
export type Peer = Static<typeof Peer>;
export const Devices = tailscalePlugin.thing("devices", {
	version: 1,
	make: { atLeast: admin, for: "people" },
	state: {},
	methods: {
		discover: method(obj({}), obj({ user: str(), peers: arr(Peer) })),
		test: method(obj({ ip: str(), user: str(), fingerprint: str() }), obj({ keys: arr(str()) })),
	},
	ticks: { manage: { label: messages.message("manage"), gives: ["discover", "test"], for: "people", atLeast: admin } },
});
