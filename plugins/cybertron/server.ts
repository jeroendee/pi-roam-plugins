import { defineFacet } from '@earendil-works/pi-roam/v1';
import { admitOwner } from '@earendil-works/pi-roam/v1/server';
import { Monitor, type Sample } from './contract.ts';
import { measure } from './metrics.ts';

export default defineFacet(host => {
  let pending:Promise<Sample> | undefined;
  host.serve(Monitor, () => ({
    sample:() => pending ??= measure().finally(() => {pending = undefined;}),
  }), {admit:admitOwner});
});
