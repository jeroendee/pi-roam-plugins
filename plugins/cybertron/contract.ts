import { int, method, obj, Server, type Static } from '@earendil-works/pi-roam/v1';
import { cybertron } from './plugin.ts';

export const app = cybertron.app('app');
const capacity = obj({used:int(), total:int()});
const sample = obj({cpu:int(), cores:int(), ram:capacity, disk:capacity, uptime:int()});
export type Sample = Static<typeof sample>;
export const Monitor = cybertron.remote('monitor', {
  version:1, params:{}, hostAddress:() => Server(), admission:obj({}), state:{},
  methods:{sample:method(obj({}),sample)},
});
