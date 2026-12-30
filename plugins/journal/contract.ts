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
