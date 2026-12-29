import { BACKGROUND_CONTEXT, defineFacet, sessionOf, withAbortSignal, withTicks, Workspace } from '@earendil-works/pi-roam/v1';
import { admitOwner, makeWorkspace, ServerRuntime, Things } from '@earendil-works/pi-roam/v1/server';
import { SessionControl, SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import { article, Notice } from './article.ts';
import { Reader, Summarizer } from './contract.ts';
import { parseSummary, prompt } from './summary.ts';

export default defineFacet(host => {
  host.serve(Reader, (_,principal,_admitted,self) => {
    const runtime = self.registry(ServerRuntime);
    return {
      async read({url,language,model},ctx) {
        const empty = {title:'',source:'',summary:'',points:[]};
        const timeout = AbortSignal.timeout(120000);
        let failure = 'Could not load the article. Check the URL and try again.';
        try {
          if (principal.kind !== 'person') throw new Notice('Only the owner can use TL;DR.');
          const {title,source,text} = await article(url);
          if (text.length > 60000) throw new Notice('This article exceeds 60,000 characters. Try a shorter article.');
          failure = 'Check the selected model. Sign in to its provider if necessary.';
          const server = runtime.value.host;
          // Apply the picker choice to this private session only.
          const {workspace,parent} = await server.root(async root => {
            const things = await root.get(Things,{});
            const parent = await things.pi({},root);
            const {workspace} = await makeWorkspace(things,SessionWorkspace,{
              workspace:parent,name:'TL;DR',input:{model,shared:false,location:null},
              by:{kind:'person',person:principal.person},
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
            return {title,source,...parseSummary(answer),error:''};
          } finally {
            await server.root(async root => {
              const above = await root.get(Workspace,{workspace:parent});
              await withTicks(above,'move')!.archiveWorkspace({workspace,archived:true},root);
            },withAbortSignal(AbortSignal.timeout(10000),BACKGROUND_CONTEXT))
              .catch(() => console.warn('TL;DR: Could not archive the private session.',session));
          }
        } catch (e) {
          return {...empty,error:timeout.aborted ? 'The agent timed out. Try again.' : e instanceof Notice ? e.message : failure};
        }
      },
    };
  }, {admit:admitOwner});
});
