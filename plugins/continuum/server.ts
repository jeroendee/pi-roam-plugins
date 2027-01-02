import { allow, constant, defineFacet, deny, ShareList, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { OwnerAccess, callerKey, ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { Grants } from "./grant.ts";
import { inspect } from "./history.ts";
import { Permission, Recall } from "./recall.ts";

export default defineFacet((host) => {
  const grants = new Grants();
  host.serve(
    Permission,
    ({ session }, principal, { thing }, self) => {
      if (principal.kind !== "person") throw new Error("Owner only");
      const runtime = self.registry(ServerRuntime);
      const source = self.get(SessionSearch, {});
      const share = self.get(ShareList, { workspace: session, thing });
      const privateHere = self.derive(
        [share.list],
        ([list]) =>
          list.rows.length > 0 &&
          list.rows.every(({ party }) =>
            party.kind === "person"
              ? party.person === principal.person
              : party.kind === "agent" && party.session === session,
          ),
      );
      const enabled = self.writable(false);
      let revoke: (() => void) | undefined;
      self.open(
        async () => null,
        () => revoke?.(),
      );
      self.on(privateHere, ({ value }) => {
        if (!value) {
          revoke?.();
          revoke = undefined;
          enabled.set(false);
        }
      });
      return {
        enabled: self.derive([enabled], ([on]) => on),
        change: async ({ enabled: on }) => {
          if (on && !revoke) {
            if (!privateHere.value) throw new Error("Use a private session");
            revoke = grants.enable(
              session,
              (query, ctx) => source.search({ query, limit: 30 }, ctx),
              () =>
                source.state.value.kind === "live" && share.state.value.kind === "live" && privateHere.value,
              (anchor, request, ctx) =>
                runtime.value.host.root(
                  (root) => inspect(anchor, request, root),
                  withAbortSignal(AbortSignal.timeout(12000), ctx),
                  { principal },
                ),
            );
          } else if (!on) {
            revoke?.();
            revoke = undefined;
          }
          enabled.set(on);
          return null;
        },
      };
    },
    {
      admit: ({ session }, principal, self) => {
        if (principal.kind !== "person") return constant(deny("Owner only"));
        const key = callerKey(principal);
        const owner = self.get(OwnerAccess, { callerKey: key });
        const access = self.get(SessionAccess, { session, callerKey: key });
        return self.derive([owner.owner, access.answer], ([isOwner, answer]) =>
          isOwner && answer?.ticks.includes("read")
            ? allow({ thing: answer.agentThing })
            : deny("Owner only"),
        );
      },
    },
  );
  host.serve(
    Recall,
    (_params, _principal, { session }) => ({
      search: (args, ctx) => grants.lookup(session, args, ctx),
      explore: (args, ctx) => grants.lookup(session, args, ctx),
    }),
    {
      admit: (_, p) =>
        constant(p.kind === "worker" ? allow({ session: p.session }) : deny("Session worker only")),
    },
  );
});
