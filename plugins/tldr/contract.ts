import { ModelChoice } from '@earendil-works/pi-roam/v1/harness';
import { arr, method, obj, oneOf, Server, Session, SessionId, str } from '@earendil-works/pi-roam/v1';
import { tldr } from './plugin.ts';

export const app = tldr.app('app');
// A new endpoint prevents an older, local-only form from inadvertently sending text to a model.
export const Reader = tldr.remote('summaries', {
  version: 1, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: {
    read: method(obj({ model: ModelChoice, url: str({max:4096}), language: oneOf('English','Dutch') }), obj({
      title: str(), source: str(), summary: str(), points: arr(str()), error: str(),
    })),
  },
});

export const Summarizer = tldr.remote('summarizer', {
  version: 1, params: {session:SessionId}, hostAddress: ({session}) => Session({session}),
  admission: obj({}), state: {},
  methods: { run: method(obj({prompt:str(),model:ModelChoice}), str()) },
});
