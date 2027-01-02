import {
  and,
  eq,
  type FacetHost,
  type PiRoamPrincipal,
  PersonId,
  SessionId,
  method,
  queries,
  query,
  obj,
  bool,
} from "@earendil-works/pi-roam/v1";
import { continuumPlugin } from "./plugin.ts";

// A negative override, never authority. One independent key per owner and session.
const key = { person: PersonId, session: SessionId };
const rows = continuumPlugin.table("pauses", {
  version: 1,
  columns: { ...key, paused: bool() },
  key: ["person", "session"],
});
export const Pauses = continuumPlugin.local("pause-store", {
  version: 1,
  params: {},
  members: {
    values: queries(obj({ paused: bool() }), { one: obj(key) }),
    set: method(obj({ ...key, paused: bool() })),
  },
});
export function servePauses(host: FacetHost<PiRoamPrincipal>) {
  host.serve(Pauses, (_params, self) => {
    const table = self.table(rows);
    return {
      values: self.queries(
        table,
        { reads: ["paused"], map: ({ paused }) => ({ paused }) },
        {
          one: ({ person, session }: { person: PersonId; session: SessionId }) =>
            query(rows).where((row) => and(eq(row.person, person), eq(row.session, session))),
        },
      ),
      set: ({ person, session, paused }, ctx) =>
        self.tx(async (tx) => {
          if (paused) tx.put(table, { person, session, paused });
          else if (await tx.get(table, { person, session })) tx.delete(table, { person, session });
          return null;
        }, ctx),
    };
  });
}
