import { allow, constant, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { Grants } from "./grant.ts";
import { Permission, Recall } from "./recall.ts";

export default defineFacet(host => {
  const grants = new Grants();
  host.serve(Permission, ({ session }, _principal, _admission, self) => {
    // This reference belongs to the authenticated owner. Never pass it to the worker.
    const source = self.get(SessionSearch, {});
    const enabled = self.writable(false);
    let revoke: (() => void) | undefined;
    self.open(async () => null, () => revoke?.());
    return {
      enabled: self.derive([enabled], ([on]) => on),
      change: async ({ enabled: on }) => {
        if (on) {
          revoke ??= grants.enable(session,
            (query, ctx) => source.search({ query, limit: 30 }, ctx),
            () => source.state.value.kind === "live");
        } else {
          revoke?.();
          revoke = undefined;
        }
        enabled.set(on);
        return null;
      },
    };
  }, { admit: admitOwner });
  host.serve(Recall, (_params, _principal, { session }) => ({
    search: ({ query }, ctx) => grants.lookup(session, query, ctx),
  }), { admit: (_, p) => constant(p.kind === "worker" ? allow({ session: p.session }) : deny("Session worker only")) });
});
