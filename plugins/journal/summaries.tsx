import { PI_WORKSPACE } from '@earendil-works/pi-roam/v1';
import { ModelChoiceOrNull } from '@earendil-works/pi-roam/v1/sessions';
import { plugin, useAction, useHeld, usePageSlot, useWorkspace } from '@earendil-works/pi-roam/v1/web';
import { useSessionModels } from '@earendil-works/pi-roam/v1/web/providers';
import { ModelSearch } from './picker.tsx';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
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

type Props = {children:ReactNode; text:string; saving:boolean; change:(text:string)=>void};

export function Summaries({text,saving,change,children}:Props) {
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
  useLayoutEffect(() => {
    if (!selected) {setBlocks([]);setIndex(0);}
  },[!!selected]);
  const active = selected && blocks.find(block => text.startsWith(block.inserted,selected.start));
  async function summarize() {
    if (!held || !model || !valid || busy || saving || !selected) return;
    const range = active ? {...selected,raw:active.inserted} : selected;
    const original = active?.original ?? selected;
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
  return <>
    <footer>
      {selected && choices.length > 1 && <select aria-label="Source link" disabled={busy || saving}
        value={choices.indexOf(selected)} onChange={event => {setIndex(Number(event.target.value));setError('');}}>
        {choices.map((link,i) => <option key={i} value={i}>{link.url}</option>)}
      </select>}
      <ModelSearch addProvidersAt={global} models={models} value={model} disabled={busy || saving}
        onChange={next => {setModel(next);setError('');}}/>
      <button disabled={!busy && (!held || saving || !valid || !selected)} onClick={() => {
        if (busy) {
          // Ignore the result locally; the provider may still finish the request.
          generation.current++;
          setBusy(false);
        } else void summarize();
      }}>{busy?'Cancel':active?'Regenerate':'Summarize'}</button>
      {active && selected && <button disabled={busy || saving} onClick={() => {
        change(replace(text,{...selected,raw:active.inserted},active.replaced));
        setBlocks(blocks.filter(b => b !== active));
      }}>Undo</button>}
      {children}
    </footer>
    {selected && <div role="status" className={css.status} data-error={!!problem}>{problem || (busy ? 'Reading the source… Cancel discards the result, but model usage may still be billed.' :
      !valid ? 'Choose a model for a Dutch summary. You can also save the link as is.' :
      active ? `${review[active.basis]} Nothing has been saved.` :
      'Dutch preview only. Your model receives the public source, not your notes.')}</div>}
  </>;
}
