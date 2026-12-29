import { arr, bool, method, obj, Server, str } from '@earendil-works/pi-roam/v1';

import { tldr } from './plugin.ts';
export const app = tldr.app('app');
export const Reader = tldr.remote('reader', {
  version: 1, params: {}, hostAddress: () => Server(), admission: obj({}), state: {},
  methods: {
    read: method(obj({ url: str(), ai: bool() }), obj({
      title: str(), source: str(), summary: str(), points: arr(str()), error: str(),
    })),
  },
});
