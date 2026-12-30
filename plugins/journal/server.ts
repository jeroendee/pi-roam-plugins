import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { defineFacet } from '@earendil-works/pi-roam/v1';
import { admitOwner, ServerRuntime } from '@earendil-works/pi-roam/v1/server';
import { Journal, type Entry, type Result } from './contract.ts';
import { save } from './capture.ts';

export default defineFacet(host => {
  host.serve(Journal, (_params, _principal, _admitted, self) => {
    const runtime = self.registry(ServerRuntime);
    return {
      async save(entry: Entry): Promise<Result> {
        const path = join(runtime.value.dataDir, 'journal.json');
        try {
          if ((await stat(path)).mode & 0o077) return 'setup';
          const connection = JSON.parse(await readFile(path, 'utf8'));
          return await save(connection, entry);
        } catch { return 'setup'; }
      },
    };
  }, {admit:admitOwner});
});
