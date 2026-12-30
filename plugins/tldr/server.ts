import { BACKGROUND_CONTEXT, defineFacet, sessionOf, uuidv7, withAbortSignal, withTicks, Workspace } from '@earendil-works/pi-roam/v1';
import { admitOwner, makeWorkspace, ServerRuntime, Things } from '@earendil-works/pi-roam/v1/server';
import { SessionControl, SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import { article, favicon, Notice } from './article.ts';
import { Reader, Summarizer } from './contract.ts';
import { parseSummary, prompt, summaryLanguage } from './summary.ts';

import { History, serveHistory } from './history.ts';

export default defineFacet(host => {
  serveHistory(host);
  const pending = new Map<string,Promise<string>>();
  host.serve(Reader, (_,principal,_admitted,self) => {
    const runtime = self.registry(ServerRuntime);
    if (principal.kind !== 'person') throw new Notice('Only the owner can use TL;DR.');
    const person = principal.person;
    const history = self.get(History,{});
    return {
      remove: ({id},ctx) => history.remove({person,id},ctx),
      async favicon({id},ctx) {
        const source = await history.source({person,id},ctx);
        if (!source) return '';
        const origin = new URL(source).origin;
        const cached = await history.icon({person,origin},ctx);
        if (cached.data || Date.now()-cached.checked < 86_400_000) return cached.data;
        const key = JSON.stringify([person,origin]);
        let request = pending.get(key);
        if (!request) {
          request = favicon(origin).finally(() => pending.delete(key));
          pending.set(key,request);
        }
        const data = await request;
        await history.remember({person,id,origin,data},ctx);
        return data;
      },
      history: ({before},ctx) => history.page({person,before},ctx),
      async read({url,language:choice,model},ctx) {
        const timeout = AbortSignal.timeout(120000);
        let failure = 'Could not load the article. Check the URL and try again.';
        try {
          const {title,source,text} = await article(url);
          if (text.length > 60000) throw new Notice('This article exceeds 60,000 characters. Try a shorter article.');
          const language = summaryLanguage(text,choice);
          failure = 'Check the selected model. Sign in to its provider if necessary.';
          const server = runtime.value.host;
          // Apply the picker choice to this private session only.
          const {workspace,parent} = await server.root(async root => {
            const things = await root.get(Things,{});
            const parent = await things.pi({},root);
            const {workspace} = await makeWorkspace(things,SessionWorkspace,{
              workspace:parent,name:'TL;DR',input:{model,shared:false,location:null},
              by:{kind:'person',person},
            },root);
            return {workspace,parent};
          },ctx);
          const session = sessionOf(workspace);
          try {
            const answer = await server.root(async root => {
              const worker = await root.get(Summarizer,{session});
              const status = await worker.run({model,prompt:prompt(text,language)},root);
              if (status !== 'done') return '';
              const control = await root.get(SessionControl,{session});
              const result = await control.answer({entries:10},root);
              return result.answers.at(-1)?.text ?? '';
            },withAbortSignal(timeout,ctx));
            if (!answer) throw new Notice(failure);
            const result = {title,source,...parseSummary(answer),id:uuidv7(),created:Date.now(),language,model:model.model};
            try {
              await history.save({person,result},ctx);
              return {result,error:''};
            } catch {
              return {result,error:'Could not save this summary to History. Copy it before leaving.'};
            }
          } finally {
            await server.root(async root => {
              const above = await root.get(Workspace,{workspace:parent});
              await withTicks(above,'move')!.archiveWorkspace({workspace,archived:true},root);
            },withAbortSignal(AbortSignal.timeout(10000),BACKGROUND_CONTEXT))
              .catch(() => console.warn('TL;DR: Could not archive the private session.',session));
          }
        } catch (e) {
          return {result:null,error:timeout.aborted ? 'The agent timed out. Try again.' : e instanceof Notice ? e.message : failure};
        }
      },
    };
  }, {admit:admitOwner});
});
