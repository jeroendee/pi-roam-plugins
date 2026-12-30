import { ModelChoice } from '@earendil-works/pi-roam/v1/harness';
import { arr, bool, int, nullable, type Static, method, obj, oneOf, Server, Session, SessionId, str } from '@earendil-works/pi-roam/v1';
import { tldr } from './plugin.ts';

export const app = tldr.app('app');
const LanguageChoice = oneOf('Auto','Dutch','English');
export type LanguageChoice = Static<typeof LanguageChoice>;
export const Saved = obj({
  id:str(), created:int(), language:str(), model:str(),
  title:str(), source:str(), summary:str(), points:arr(str()),
});
export type Saved = Static<typeof Saved>;
export const historyPage = obj({items:arr(Saved), more:bool()});

export const Reader = tldr.remote('summaries', {
  version: 4, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: {
    read: method(obj({model:ModelChoice, url:str({max:4096}), language:LanguageChoice}),
      obj({result:nullable(Saved),error:str()})),
    remove: method(obj({id:str({max:36})})),
    favicon: method(obj({id:str({max:36})}),str()),
    history: method(obj({before:str({max:36})}),historyPage),
  },
});

export const Summarizer = tldr.remote('summarizer', {
  version: 1, params: {session:SessionId}, hostAddress: ({session}) => Session({session}),
  admission: obj({}), state: {},
  methods: { run: method(obj({prompt:str(),model:ModelChoice}), str()) },
});
