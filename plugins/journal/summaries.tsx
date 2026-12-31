import { PI_WORKSPACE } from '@earendil-works/pi-roam/v1';
import { ModelChoiceOrNull } from '@earendil-works/pi-roam/v1/sessions';
import { plugin, useAction, useHeld, usePageSlot, useWorkspace } from '@earendil-works/pi-roam/v1/web';
import { ModelPicker, useSessionModels } from '@earendil-works/pi-roam/v1/web/providers';
import { useLayoutEffect, useRef, useState } from 'react';
import { Preview } from './contract.ts';
import { links, preview, replace, type PreviewBlock } from './draft.ts';
import css from './journal.module.css';

const choice = plugin('jeroendee.journal').pageSlot<ModelChoiceOrNull>('model', {
  initial:null, stored:{version:1,schema:ModelChoiceOrNull},
});

const review = {
  transcript:'Review the Dutch summary of the transcript.',
  'video-description':'Review the Dutch text. It uses only the video description.',
  other:'Review the Dutch text above.',
};
type Block = PreviewBlock & {basis:keyof typeof review};

type Props = {text:string; saving:boolean; change:(text:string)=>void};

export function Summaries({text,saving,change}:Props) {
  const hold = useHeld(Preview,{},[]);
  const held = hold.kind === 'ready' ? hold.held : undefined;
  const {overlap} = useAction(held);
  const pi = useWorkspace(PI_WORKSPACE,['info']);
  const global = pi.kind === 'ready' ? pi.held.data.info.workspace : undefined;
  const offered = useSessionModels(global,'new');
  const models = offered.kind === 'ready' ? offered.rows : undefined;
  const [model,setModel] = usePageSlot(choice);
  const valid = model && models?.some(row => row.provider === model.provider && row.models.some(m => m.model === model.model));
  const [index,setIndex] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [blocks,setBlocks] = useState<Block[]>([]);
  const generation = useRef(0);
  // Typing, saving or navigating away invalidates an outstanding response.
  useLayoutEffect(() => {
    setBusy(false);
    setError('');
    return () => {generation.current++;};
  },[text,saving]);
  const choices = links(text);
  const selected = choices[index] ?? choices[0];
  if (!selected) return null;
  const active = blocks.find(block => text.startsWith(block.inserted,selected.start));
  const range = active ? {...selected,raw:active.inserted} : selected;
  const original = active?.original ?? selected;
  async function summarize() {
    if (!held || !model || !valid || busy || saving) return;
    const fail = (message:string) => setError(active ? `Your previous preview is unchanged. ${message}` : message);
    const turn = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const answer = await overlap(ctx => held.plain.summarize({url:original.url, model},ctx));
      if (turn !== generation.current) return;
      if (answer.kind !== 'done') throw new Error();
      const {title,summary,error,basis} = answer.value;
      if (error) {fail(error);return;}
      const base = replace(text,range,active?.replaced ?? original.raw);
      const block = preview(base,{...original,start:range.start},title,summary);
      // Keep other links independently reversible. A manual change to the
      // generated text invalidates its replacement range, never the draft.
      setBlocks([{...block,basis},...blocks.filter(b => b !== active && text.includes(b.inserted))]);
      change(replace(base,{...block.original,raw:block.replaced},block.inserted));
    } catch {
      if (turn === generation.current) fail('Could not generate a summary. Try again.');
    } finally {
      if (turn === generation.current) setBusy(false);
    }
  }
  const problem = error || (hold.kind === 'failed' || hold.kind === 'unavailable' ? 'Summary service unavailable.' :
    offered.kind === 'failed' || offered.kind === 'unavailable' ? 'Cannot load Pi Roam models.' : '');
  return <section className={css.tools} aria-label="Dutch summary">
    {choices.length > 1 && <select aria-label="Source link" disabled={busy || saving}
      value={choices.indexOf(selected)} onChange={event => {setIndex(Number(event.target.value));setError('');}}>
      {choices.map((link,i) => <option key={i} value={i}>{link.url}</option>)}
    </select>}
    <div className={css.actions}>
      <div className={css.picker}><ModelPicker models={models} value={model} addProvidersAt={global}
        onChange={next => {if (!busy && !saving) {setModel(next);setError('');}}}/></div>
      {active && <button className={css.undo} disabled={busy || saving} onClick={() => {
        change(replace(text,range,active.replaced)); setBlocks(blocks.filter(b => b !== active));
      }}>Undo</button>}
      <button className={css.generate} disabled={!held || busy || saving || !valid} onClick={() => void summarize()}>
        {busy?'Summarizing…':active?'Regenerate':'Summarize'}
      </button>
    </div>
    <div role="status" data-error={!!problem}>{problem || (busy ? 'Reading the source… Edit or save to discard the result.' :
      !valid ? 'Choose a model for a Dutch summary. You can also save the link as is.' :
      active ? `${review[active.basis]} Nothing has been saved.` :
      'Dutch preview only. Your model receives the public source, not your notes.')}</div>
  </section>;
}
