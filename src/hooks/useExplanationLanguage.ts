import { useCallback, useSyncExternalStore } from "react";
import type { ExplanationLanguage } from "@/lib/explanation-language";

/** Chosen on the wheel, for the page it was chosen on; gone when the learner leaves it. */
let chosen: ExplanationLanguage = "automatic";
const listeners = new Set<() => void>();

function set(next: ExplanationLanguage) {
  chosen = next;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (!listeners.size) chosen = "automatic";
  };
}

/** A new «لغتك»: the explanations follow it at once, whatever the wheel was on. */
export const resetExplanationLanguage = () => set("automatic");

/** The language Uzywa explains in on this page (see lib/explanation-language). */
export function useExplanationLanguage() {
  const value = useSyncExternalStore(
    subscribe,
    () => chosen,
    () => "automatic" as const,
  );
  const setValue = useCallback((next: ExplanationLanguage) => set(next), []);
  return { value, setValue };
}
