import type { WorkspaceId } from '@earendil-works/pi-roam/v1';
import { ModelProvider, type ProviderRows } from '@earendil-works/pi-roam/v1/providers';
import type { ModelChoiceOrNull } from '@earendil-works/pi-roam/v1/sessions';
import { AddThing } from '@earendil-works/pi-roam/v1/web';
import { shownChoice } from '@earendil-works/pi-roam/v1/web/providers';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import css from './picker.module.css';

type Props = {
  models: readonly ProviderRows[] | undefined;
  value: ModelChoiceOrNull;
  disabled: boolean;
  onChange: (next: NonNullable<ModelChoiceOrNull>) => void;
  addProvidersAt?: WorkspaceId | undefined;
};

// A top-layer popover keeps the journal's theme even inside a scrolling pane.
function place(trigger: HTMLElement, panel: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const view = window.visualViewport;
  const top = view?.offsetTop ?? 0;
  const left = view?.offsetLeft ?? 0;
  const width = view?.width ?? window.innerWidth;
  const height = view?.height ?? window.innerHeight;
  const above = rect.top - top > top + height - rect.bottom;
  const room = above ? rect.top - top : top + height - rect.bottom;
  panel.style.width = `${Math.min(356, width - 24)}px`;
  panel.style.maxHeight = `${Math.min(height - 24, Math.max(220, room - 16))}px`;
  const x = Math.min(rect.left, left + width - panel.offsetWidth - 12);
  const y = above ? rect.top - panel.offsetHeight - 4 : rect.bottom + 4;
  panel.style.left = `${Math.max(left + 12, x)}px`;
  panel.style.top = `${Math.max(top + 12, Math.min(top + height - panel.offsetHeight - 12, y))}px`;
}

export function ModelSearch({models, value, disabled, onChange, addProvidersAt}: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const activeRow = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState<string>();
  const entries = useMemo(() => models?.flatMap(row => row.models.map(info => ({
    info, provider: row.provider, label: row.name,
    key: JSON.stringify([row.provider, info.model]),
    search: `${info.name} ${info.model} ${row.name} ${row.providerName}`.toLowerCase(),
  }))) ?? [], [models]);
  const chosen = entries.find(e => e.provider === value?.provider && e.info.model === value.model);
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = query ? entries.filter(e => words.every(word => e.search.includes(word))) : entries;
  const active = results.find(e => e.key === cursor) ?? results[0];
  const index = active ? results.indexOf(active) : -1;
  const shown = value && shownChoice(models, value);
  const available = !disabled && models !== undefined;

  function show() {
    setQuery('');
    setCursor(chosen?.key);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }
  function choose(entry: typeof active) {
    if (!entry || !available) return;
    onChange({provider:entry.provider, model:entry.info.model, thinking:value?.thinking ?? 'medium'});
    close();
  }

  useLayoutEffect(() => {
    if (!open) return;
    if (!available) {setOpen(false); return;}
    const popup = panel.current!;
    const button = trigger.current!;
    const reposition = () => place(button, popup);
    const view = window.visualViewport;
    const dismiss = (event: PointerEvent) => {
      const path = event.composedPath();
      if (!path.includes(button) && !path.includes(popup)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    popup.showPopover();
    reposition();
    search.current?.focus({preventScroll:true});
    const observer = new ResizeObserver(reposition);
    observer.observe(popup);
    observer.observe(button);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    view?.addEventListener('resize', reposition);
    view?.addEventListener('scroll', reposition);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      observer.disconnect();
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      view?.removeEventListener('resize', reposition);
      view?.removeEventListener('scroll', reposition);
    };
  }, [open, available]);

  useLayoutEffect(() => {
    if (open) activeRow.current?.scrollIntoView({block:'nearest'});
  }, [open, active, index, query]);

  return <>
    <button type="button" className={css.trigger} ref={trigger} disabled={!available}
      aria-label={shown ? `Model: ${shown.name}, ${chosen?.label ?? 'unavailable'}` : 'Model'}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => open ? close() : show()}
      onBlur={e => {if (open && !panel.current?.contains(e.relatedTarget)) setOpen(false);}}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') {e.preventDefault(); show(); search.current?.focus();}
        if (open && e.key === 'Escape') {e.preventDefault(); close();}
      }}>
      <span>{shown?.name ?? 'Model'}</span>
      <svg aria-hidden="true" width="10" height="6" viewBox="0 0 10 6">
        <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" fill="none"/>
      </svg>
    </button>
    {open && <div id={id} ref={panel} popover="manual" role="dialog" aria-label="Choose a model"
      className={css.panel}
      onBlur={e => {if (e.relatedTarget && e.relatedTarget !== trigger.current && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);}}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {e.preventDefault(); close();}
      }}>
      <input ref={search} role="combobox" aria-label="Search models or providers" autoComplete="off"
        aria-expanded="true" aria-autocomplete="list" aria-controls={`${id}-list`}
        aria-activedescendant={active ? `${id}-${index}` : undefined}
        placeholder="Search models or providers…" value={query}
        onChange={e => {setQuery(e.target.value); setCursor(undefined);}}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {e.preventDefault(); choose(active);}
          if (results.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setCursor(results[(index + step + results.length) % results.length]?.key);
          }
        }}/>
      <div className={css.list} role="listbox" aria-label="Models" id={`${id}-list`}>
        {results.map((entry,i) => <div key={entry.key} role="option" id={`${id}-${i}`}
          ref={entry === active ? activeRow : undefined} aria-selected={entry === chosen}
          data-active={entry === active} onMouseDown={e => e.preventDefault()} onClick={() => choose(entry)}>
          <span aria-hidden="true">{entry === chosen && '✓'}</span>
          <span>{entry.info.name}</span><small>{entry.label}</small>
        </div>)}
      </div>
      <div className={css.status} role="status">{!entries.length ? 'No models available.' : results.length ?
        `${results.length} of ${entries.length} models` : 'No results. Try another search term.'}</div>
      {!entries.length && addProvidersAt && <button type="button" onClick={() => {
        close(); setAdding(true);
      }}>Add provider</button>}
      {value && chosen?.info.reasoning && <div className={css.levels} role="group" aria-label="Thinking level">
        Thinking
        {chosen.info.thinkingLevels.map(thinking => <button key={thinking} type="button"
          aria-pressed={thinking === shown?.thinking} onClick={() => onChange({...value, thinking})}>
          {thinking}
        </button>)}
      </div>}
    </div>}
    {adding && addProvidersAt && <AddThing kind={ModelProvider} workspace={addProvidersAt}
      onAdded={() => setAdding(false)} onClose={() => setAdding(false)}/>}
  </>;
}
