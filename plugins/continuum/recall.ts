import { bool, method, obj, oneOf, Server, SessionId, type Static, str, arr } from "@earendil-works/pi-roam/v1";
import { continuumPlugin } from "./plugin.ts";

export const Permission = continuumPlugin.remote("permission", {
  version: 1, params: { session: SessionId }, hostAddress: () => Server(), admission: obj({}),
  state: { enabled: bool() }, methods: { change: method(obj({ enabled: bool() })) },
});
export const Query = obj({ query: str({ min: 3, max: 120 }) });
export const Result = obj({
  status: oneOf("off", "limited", "invalid", "unavailable", "ready"),
  reminders: arr(str()),
});
export type Result = Static<typeof Result>;
export const Recall = continuumPlugin.remote("recall", {
  version: 1, params: {}, hostAddress: () => Server(), admission: obj({ session: SessionId }),
  methods: { search: method(Query, Result) },
});
