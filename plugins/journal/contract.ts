import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { Session, SessionId } from "@earendil-works/pi-roam/v1";
import { method, obj, oneOf, Server, str, type Static } from '@earendil-works/pi-roam/v1';
import { journal } from './plugin.ts';

// A single Pi-level launch target. No draft, credentials or capabilities live here.
const words = {title:'Journal',open:'Open Journal'};
export const messages = journal.messages({en:words,de:words});
export const JournalKind = journal.thing('launcher', {
  version:1, seed:{name:'Journal',input:{}}, state:{}, methods:{},
  ticks:{open:{label:messages.message('open'),for:'people'}},
});
export const JournalView = journal.view('editor');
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
  version: 2, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: {
    summarize: method(obj({ url:str({max:4096}), model:ModelChoice }),
      obj({ title:str(), summary:str(), error:str(), basis:oneOf('transcript','video-description','other') })),
  },
});
export const Summarizer = journal.remote('summarizer', {
  version: 1, params: {session:SessionId}, hostAddress: ({session}) => Session({session}),
  admission: obj({}), state: {},
  methods: { run: method(obj({prompt:str(),model:ModelChoice}), str()) },
});
