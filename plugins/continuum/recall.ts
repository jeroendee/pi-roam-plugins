import {
  ThingId,
  PersonId,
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

export const Mode = oneOf("off", "manual", "automatic");
export type Mode = Static<typeof Mode>;
export const MemoryMode = continuumPlugin.preference<Mode>("memory-mode", {
  version: 1,
  schema: Mode,
  default: "manual",
});
export const Permission = continuumPlugin.remote("personal-permission", {
  version: 1,
  params: { session: SessionId },
  hostAddress: () => Server(),
  admission: obj({ thing: ThingId }),
  state: { enabled: bool(), mode: Mode, paused: bool(), privateHere: bool() },
  methods: { change: method(obj({ enabled: bool() })), pause: method(obj({ paused: bool() })) },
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
export const Recall = continuumPlugin.remote("personal-recall", {
  version: 1,
  params: {},
  hostAddress: () => Server(),
  admission: obj({ session: SessionId }),
  methods: {
    search: method(obj({ person: PersonId, args: Query }), Result),
    explore: method(obj({ person: PersonId, args: Explore }), Result),
  },
});
