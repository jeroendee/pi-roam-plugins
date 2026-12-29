import { defineFacet } from '@earendil-works/pi-roam/v1';
import { admitOwner } from '@earendil-works/pi-roam/v1/server';
import { Reader } from './contract.ts';
import { read } from './summary.ts';

export default defineFacet(host => {
  host.serve(Reader, () => ({ read }), { admit: admitOwner });
});
