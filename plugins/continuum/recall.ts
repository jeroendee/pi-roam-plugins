import {
  ThingId,
  bool,
  method,
  obj,
  oneOf,
  Server,
  SessionId,
  type Static,
  str,
  arr,
  int,
  opt,
} from "@earendil-works/pi-roam/v1";
import { continuumPlugin } from "./plugin.ts";

export const Permission = continuumPlugin.remote("exploration-permission", {
  version: 1,
  params: { session: SessionId },
  hostAddress: () => Server(),
  admission: obj({ thing: ThingId }),
  state: { enabled: bool() },
  methods: { change: method(obj({ enabled: bool() })) },
});
export const Query = obj({ query: str({ min: 3, max: 120 }) });
export const Explore = obj({
  ref: str({ min: 1, max: 64 }),
  mode: oneOf("read", "passage", "around", "session", "related", "cite"),
  offset: opt(int({ min: 0, max: 2000000 })),
  query: opt(str({ min: 3, max: 120 })),
});
export type Explore = Static<typeof Explore>;
export const Result = obj({
  status: oneOf("off", "limited", "invalid", "unavailable", "ready"),
  reminders: arr(str()),
  remaining: opt(int({ min: 0 })),
});
export type Result = Static<typeof Result>;
export const Recall = continuumPlugin.remote("discovery", {
  version: 1,
  params: {},
  hostAddress: () => Server(),
  admission: obj({ session: SessionId }),
  methods: { search: method(Query, Result), explore: method(Explore, Result) },
});
