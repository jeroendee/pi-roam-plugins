import css from "./recall.module.css";
import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { badgeText } from "./activity.ts";

// Coding has no composer slot beside Share. Stay scoped to this composer and
// keep the native below slot as a fallback in other apps and older layouts.
export function RecallPlacement({ children }: { children: ReactNode }) {
  const fallback = useRef<HTMLSpanElement>(null);
  const [mount, setMount] = useState<HTMLSpanElement>();
  useLayoutEffect(() => {
    const composer = fallback.current?.closest("[data-composer-below]")?.previousElementSibling;
    const dock = composer?.matches("[data-composer]") ? composer.previousElementSibling : null;
    if (!dock) return;
    const slot = document.createElement("span");
    slot.className = css.slot!;
    function sync() {
      const share = dock?.querySelector(":scope > [data-coding-here]");
      if (share) {
        if (slot.nextElementSibling !== share) share.before(slot);
        setMount(slot);
      } else {
        slot.remove();
        setMount(undefined);
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(dock, { childList: true });
    sync();
    return () => {
      observer.disconnect();
      slot.remove();
    };
  }, []);
  return mount ? createPortal(children, mount) : <span ref={fallback}>{children}</span>;
}

export function RecallButton({ active, paused, total, busy, open }: {
  active: boolean;
  paused: boolean;
  total: number;
  busy: boolean;
  open: () => void;
}) {
  // Fast calls may start and finish in the same render. Let one pulse play
  // on completion, but never replay existing activity on first connection.
  const previous = useRef(active ? total : undefined);
  const [pulse, setPulse] = useState(false);
  useLayoutEffect(() => {
    const increased = active && previous.current !== undefined && total > previous.current;
    previous.current = active ? total : undefined;
    setPulse(increased);
    if (!increased) return;
    const timer = setTimeout(() => setPulse(false), 1100);
    return () => clearTimeout(timer);
  }, [active, total]);
  const state = busy ? "Looking up" : active ? "Agent on" : paused ? "Paused" : "Agent off";
  const label = `Recall · ${state}${active ? ` · ${total} ${total === 1 ? "lookup" : "lookups"}` : ""}`;
  const badge = badgeText(total);
  return (
    <button type="button" className={css.brain} data-continuum-recall="" aria-label={label} title={label}
      aria-haspopup="dialog" data-active={active || undefined} aria-busy={busy} onClick={open}>
      <span aria-hidden="true">
        {active && (busy || pulse) && <i />}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          {[false, true].map((mirror) => (
            <path key={String(mirror)} transform={mirror ? "translate(24 0) scale(-1 1)" : undefined}
              d="M12 5a3 3 0 0 0-6-.2A4 4 0 0 0 3.5 11 4.2 4.2 0 0 0 5 18.3 3.55 3.55 0 0 0 12 18Z M6 4.8Q6 7 8 7.5 M3.5 11Q5 10 6.5 11 M12 9Q12 12 9 13 M5 18.3Q4.8 16 7 15.5" />
          ))}
          {!active && <path d="M2 2L22 22" />}
        </svg>
      </span>
      {badge && <b aria-hidden="true">{badge}</b>}
    </button>
  );
}
