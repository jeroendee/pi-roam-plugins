import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { BACKGROUND_CONTEXT, defineFacet, sessionOf, withAbortSignal, withTicks, Workspace } from '@earendil-works/pi-roam/v1';
import { admitOwner, makeWorkspace, ServerRuntime, Things } from '@earendil-works/pi-roam/v1/server';
import { SessionControl, SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import { source, Notice } from './sources.ts';
import { prompt, parseSummary } from './summary.ts';
import { Journal, Preview, Summarizer, type Entry, type Result } from './contract.ts';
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

  host.serve(Preview, (_,principal,_admitted,self) => {
    if (principal.kind !== 'person') throw new Error('Owner required');
    const person = principal.person;
    const runtime = self.registry(ServerRuntime);
    return {
      async summarize({url,model},ctx) {
        const timeout = AbortSignal.timeout(120000);
        let failure = 'Could not read the public source. Check the URL and try again.';
        try {
          const {title,text} = await source(url);
          if (!text.trim()) throw new Notice('No public text found.');
          failure = 'Check the selected model and sign in to its provider if necessary.';
          const server = runtime.value.host;
          // Apply the picker choice to this private session only.
          const {workspace,parent} = await server.root(async root => {
            const things = await root.get(Things,{});
            const parent = await things.pi({},root);
            const {workspace} = await makeWorkspace(things,SessionWorkspace,{
              workspace:parent,name:'Journal summary',input:{model,shared:false,location:null},
              by:{kind:'person',person},
            },root);
            return {workspace,parent};
          },ctx);
          const session = sessionOf(workspace);
          try {
            const answer = await server.root(async root => {
              const worker = await root.get(Summarizer,{session});
              const status = await worker.run({model,prompt:prompt(text)},root);
              if (status !== 'done') return '';
              const control = await root.get(SessionControl,{session});
              const result = await control.answer({entries:10},root);
              return result.answers.at(-1)?.text ?? '';
            },withAbortSignal(timeout,ctx));
            if (!answer) throw new Notice(failure);
            const summary = parseSummary(answer);
            if (!summary) throw new Notice('The model did not return a short summary. Try again.');
            return {title,summary,error:''};
          } finally {
            await server.root(async root => {
              const above = await root.get(Workspace,{workspace:parent});
              await withTicks(above,'move')!.archiveWorkspace({workspace,archived:true},root);
            },withAbortSignal(AbortSignal.timeout(10000),BACKGROUND_CONTEXT))
              .catch(() => console.warn('Journal: Could not archive the private session.',session));
          }
        } catch (e) {
          const error = timeout.aborted ? 'The summary timed out. Try again.' : e instanceof Notice ? e.message : failure;
          return {title:'',summary:'',error};
        }
      },
    };
  }, {admit:admitOwner});
});
