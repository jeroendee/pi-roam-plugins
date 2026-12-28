import { userInfo } from "node:os";
import { type Ctx, defineFacet, forbidden, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { callerKey, OwnerAccess, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Devices } from "./contract.ts";
import { list, probe } from "./discovery.ts";
export default defineFacet((host) => {
	thingServer(host, Devices, {
		implement: ({ caller }) => {
			async function owner(ctx: Ctx<PiRoamPrincipal>) {
				if (
					caller.kind !== "person" ||
					!(await ctx.get(OwnerAccess, { callerKey: callerKey({ ...caller, name: "" }) })).owner.value
				)
					throw forbidden("Only the Pi owner may access Tailscale.");
			}
			return {
				discover: async (_, ctx) => {
					await owner(ctx);
					return {
						user: userInfo().username,
						peers: (await list()).map(({ name, online, ip, fingerprint }) => ({ name, online, ip, fingerprint })),
					};
				},
				test: async (args, ctx) => {
					await owner(ctx);
					return probe(args);
				},
			};
		},
	});
});
