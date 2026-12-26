// How an Armenian text is said, in Latin letters under it, for a learner who does not read the Armenian
// alphabet yet. On by itself in the A1 stops and lessons, off above; the pill «اللفظ» turns it on or
// off everywhere, and the device remembers it. Nothing of this shows in another language: a text
// without Armenian letters has no line.
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { soundLine } from "@/lib/armenian";
import "./armenian-sound.css";

const KEY = "rita_armenian_sound";
const listeners = new Set<() => void>();
/** The choice when the device cannot keep it (private window): it lasts this visit. */
let chosen: string | null = null;

function saved(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? chosen;
  } catch {
    return chosen;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the sound shows on a page, by the title of its stop or lesson ("A1-U02-W1 · …"). */
export function useArmenianSound(title: string | null | undefined): {
  on: boolean;
  toggle: () => void;
} {
  const choice = useSyncExternalStore(subscribe, saved, () => null);
  const on = choice ? choice === "on" : /^\s*A1\b/i.test(title ?? "");
  return {
    on,
    toggle: () => {
      chosen = on ? "off" : "on";
      try {
        window.localStorage.setItem(KEY, chosen);
      } catch {
        /* kept in `chosen` for this visit */
      }
      for (const listener of listeners) listener();
    },
  };
}

const Shown = createContext(false);

export function ArmenianSounds({ on, children }: { on: boolean; children: ReactNode }) {
  return <Shown.Provider value={on}>{children}</Shown.Provider>;
}

/** The line itself; nothing when it is off or there is nothing to say. */
export function SoundLine({ text }: { text: string }) {
  const line = useContext(Shown) ? soundLine(text) : "";
  if (!line) return null;
  return (
    <span className="hy-sound" dir="ltr" lang="hy-Latn">
      {line}
    </span>
  );
}

export function SoundSwitch({
  on,
  onToggle,
  label,
  hint,
}: {
  on: boolean;
  onToggle: () => void;
  /** «اللفظ» or "Sound", in the page's language. */
  label: string;
  hint: string;
}) {
  return (
    <button type="button" className="hy-switch" aria-pressed={on} title={hint} onClick={onToggle}>
      {label}
    </button>
  );
}
