import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_LEARNER_LANGUAGE,
  LEARNER_CHANGED_EVENT,
  LEARNER_STORAGE_KEY,
  hasLearnerChoice,
  parseLearnerLanguage,
  parseSpokenLanguage,
  writeLearnerLanguage,
  type LearnerLanguage,
} from "@/lib/learner-language";
import { resetExplanationLanguage } from "@/hooks/useExplanationLanguage";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function raw(): string | null {
  try {
    return storage()?.getItem(LEARNER_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === LEARNER_STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage); // another tab
  window.addEventListener("rita-cloud-sync", onChange); // the account's saved value arrived
  window.addEventListener(LEARNER_CHANGED_EVENT, onChange); // this page
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("rita-cloud-sync", onChange);
    window.removeEventListener(LEARNER_CHANGED_EVENT, onChange);
  };
}

/** The learner's language right now, outside React (call start, a request). */
export function currentLearnerLanguage(): LearnerLanguage {
  return parseLearnerLanguage(raw());
}

/** The language itself ("hi"), outside React (a request that has to answer in it). */
export function currentSpokenLanguage(): string {
  return parseSpokenLanguage(raw());
}

/**
 * The learner's own language («لغتك», see lib/learner-language): `code` is the language itself,
 * `value` the written copy to start from ("ar" or "en"). Lessons, the books and Uzywa's
 * explanations follow it at once; the study wheel can still switch the explanations for a while.
 */
export function useLearnerLanguage() {
  const value = useSyncExternalStore(
    subscribe,
    () => parseLearnerLanguage(raw()),
    () => DEFAULT_LEARNER_LANGUAGE,
  );
  const code = useSyncExternalStore(
    subscribe,
    () => parseSpokenLanguage(raw()),
    () => DEFAULT_LEARNER_LANGUAGE,
  );
  const chosen = useSyncExternalStore(
    subscribe,
    () => hasLearnerChoice(raw()),
    () => false,
  );
  const setValue = useCallback((next: string) => {
    writeLearnerLanguage(storage(), next);
    window.dispatchEvent(new Event(LEARNER_CHANGED_EVENT));
    resetExplanationLanguage();
  }, []);
  /** Pick the words for the learner: `t(arabic, english)`. */
  const t = useCallback(<T>(ar: T, en: T): T => (value === "en" ? en : ar), [value]);
  return { value, code, chosen, setValue, t };
}
