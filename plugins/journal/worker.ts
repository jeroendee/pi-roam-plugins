import { allow, constant, defineFacet, deny, until, uuidv7 } from '@earendil-works/pi-roam/v1';
import { SessionHarness } from '@earendil-works/pi-roam/v1/worker/harness';
import { Summarizer } from './contract.ts';
import { journal } from './plugin.ts';

export default defineFacet(host => {
  host.serve(Summarizer, (_params,_caller,_admitted,self) => {
    const harness = self.registry(SessionHarness);
    return {
      async run({prompt,model},ctx) {
        const open = (await until(harness,value => value !== undefined,ctx))!;
        await open.ready(ctx);
        const conversation = await open.durable.root(ctx);
        // Only the fresh private session made for this request. Web text must never trigger tools.
        await conversation.configure({tools:[],modelTools:[],maxTurns:1},ctx);
        const agent = await conversation.agent(ctx);
        if (agent.model?.provider !== model.provider || agent.model.modelId !== model.model) return 'missing';
        if (agent.tools.length || agent.callable.length || agent.deferred.length) return 'unsafe';
        const id = await open.submit(undefined, {
          author:{kind:'plugin',plugin:journal.name,name:'Journal'}, text:prompt,requestId:uuidv7(),
        },ctx);
        const submission = await open.durable.submission(id,ctx);
        return (await submission?.wait(ctx))?.status ?? 'failed';
      },
    };
  }, {admit: (_,caller) => constant(caller.kind === 'server' ? allow({}) : deny('Server only.'))});
});
