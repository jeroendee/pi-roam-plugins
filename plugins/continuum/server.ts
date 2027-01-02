import { allow, constant, defineFacet, deny, ShareList, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { OwnerAccess, callerKey, ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { recent, type Activity } from "./activity.ts";
import { Grants } from "./grant.ts";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Pauses, servePauses } from "./pause.ts";
import { inspect, verify } from "./history.ts";
import { MemoryMode, Permission, Recall } from "./recall.ts";

export default defineFacet((host, scope) => {
  scope.contribute(Preferences, [MemoryMode]);
  servePauses(host);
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
      const person = principal.person;
      const pref = self.get(MyPreferences, { key: MemoryMode.name });
      const pauses = self.get(Pauses, {});
      const row = self.liveQuery(pauses.values.one, { person, session }, { first: 1 });
      const paused = self.derive([row], ([r]) => r.rows.length > 0);
      const mode = self.derive([pref.current], ([value]) => readPreferenceValue(MemoryMode, value));
      const policy = self.derive([privateHere, mode, paused], ([alone, choice, blocked]) =>
        !alone || (choice === "automatic" && blocked) ? "off" : choice,
      );
      const enabled = self.writable(false);
      const busy = self.writable(false);
      const total = self.writable(0);
      const activity = self.writable<Activity[]>([]);
      const available = self.writable(false);
      self.on(privateHere, ({ value }) => {
        available.set(value);
      });
      let revoke: (() => void) | undefined;
      let activeMode: string | undefined;
      function stop() {
        revoke?.();
        revoke = undefined;
        activeMode = undefined;
        enabled.set(false);
        activity.set([]);
        total.set(0);
        busy.set(false);
      }
      self.open(
        async () => null,
        () => revoke?.(),
      );
      function start(choice: "manual" | "automatic") {
        if (revoke && activeMode === choice) return;
        stop();
        const live = () =>
          policy.value === choice &&
          [source, share, pref, pauses].every((r) => r.state.value.kind === "live");
        if (!live()) throw new Error("Memory unavailable");
        let current = true;
        const valid = () => current && live();
        const end = grants.enable(
          session,
          async (query, ctx) => {
            const hits = await source.search({ query, limit: 30 }, ctx);
            if (!valid()) return [];
            const batch = hits.filter((h) => h.session !== session).slice(0, 12);
            return runtime.value.host.root(
              (root) => verify(batch, person, root, valid),
              withAbortSignal(AbortSignal.timeout(15000), ctx),
              { principal },
            );
          },
          valid,
          (anchor, request, ctx) =>
            runtime.value.host.root(
              (root) => inspect(anchor, request, root, person, valid),
              withAbortSignal(AbortSignal.timeout(12000), ctx),
              { principal },
            ),
          person,
          choice === "automatic",
          (event) => {
            if (!valid()) return;
            activity.set(recent(activity.value, event));
            total.set(total.value + 1);
          },
          (running) => {
            if (current) busy.set(running);
          },
        );
        revoke = () => {
          current = false;
          end();
        };
        activeMode = choice;
        enabled.set(true);
      }
      self.on(policy, () => {
        const choice = policy.value;
        if (choice === "automatic") start(choice);
        else if (choice !== activeMode) stop();
      });
      return {
        busy: self.derive([busy], ([running]) => running),
        total: self.derive([total], ([count]) => count),
        activity: self.derive([activity, enabled], ([rows, on]) => (on ? rows : [])),
        enabled: self.derive([enabled], ([on]) => on),
        mode,
        paused,
        privateHere: self.derive([available], ([v]) => v),
        change: async ({ enabled: on }) => {
          if (policy.value !== "manual") throw new Error("Manual private sessions only");
          if (on) start("manual");
          else stop();
          return null;
        },
        pause: async ({ paused: blocked }, ctx) => {
          if (mode.value !== "automatic") throw new Error("Not automatic");
          await pauses.set({ person, session, paused: blocked }, ctx);
          // Only the committed live row changes the grant. A failed write must
          // not leave an apparently paused session that reactivates on reload.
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
      search: ({ args, person }, ctx) => grants.lookup(session, args, ctx, person),
      explore: ({ args, person }, ctx) => grants.lookup(session, args, ctx, person),
    }),
    {
      admit: (_, p) =>
        constant(p.kind === "worker" ? allow({ session: p.session }) : deny("Session worker only")),
    },
  );
});
