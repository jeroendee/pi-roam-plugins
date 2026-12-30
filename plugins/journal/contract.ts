import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { Session, SessionId } from "@earendil-works/pi-roam/v1";
import { method, obj, oneOf, Server, str, type Static } from '@earendil-works/pi-roam/v1';
import { journal } from './plugin.ts';

export const app = journal.app('app');
const entry = obj({ id: str({max:36}), day: str({max:10}), time: str({max:5}), text: str() });
export type Entry = Static<typeof entry>;
const result = oneOf('saved', 'setup', 'permission', 'format', 'retry');
export type Result = Static<typeof result>;
export const Journal = journal.remote('journal', {
  version: 1, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: { save: method(entry, result) },
});

// Keep summaries separate from Save. Neither the draft nor SilverBullet access
// is part of the summary request.
export const Preview = journal.remote('preview', {
  version: 1, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: {
    summarize: method(obj({ url:str({max:4096}), model:ModelChoice }),
      obj({ title:str(), summary:str(), error:str() })),
  },
});
export const Summarizer = journal.remote('summarizer', {
  version: 1, params: {session:SessionId}, hostAddress: ({session}) => Session({session}),
  admission: obj({}), state: {},
  methods: { run: method(obj({prompt:str(),model:ModelChoice}), str()) },
});
