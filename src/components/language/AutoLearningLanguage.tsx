import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { learnableLanguages } from "@/lib/learner-language";

/*
 * A new account is not asked which language it learns (owner's decision, Dec 20 2026); since Dec 28
 * it is asked once which one it speaks (FirstLanguage), and can skip it. «Your language» is Arabic
 * until the learner chooses (a missing choice already reads as Arabic, lib/learner-language), and the language being learned is set once, quietly, to
 * the first one this learner can learn (English for an Arabic speaker). Settings → Languages and the
 * top bar still switch it. Only if saving that first choice fails is the old chooser shown, so
 * nobody is stuck on an empty page.
 */

/** Tried at most once per account and visit: "done" even if the page has not caught up yet. */
type Status = "idle" | "picking" | "done" | "failed";
const status = new Map<string, Status>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = (uid: string | null): Status => (uid ? (status.get(uid) ?? "idle") : "idle");

/** True when the quiet first choice could not be saved, so the page shows the chooser instead. */
export function useAutoLanguageFailed(): boolean {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  return useSyncExternalStore(
    subscribe,
    () => read(uid) === "failed",
    () => false,
  );
}

/** Mounted once at the root: picks the first learning language for an account that has none. */
export function AutoLearningLanguage() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const learning = useLearningLanguage();
  const { code: learner } = useLearnerLanguage();
  const state = useSyncExternalStore(
    subscribe,
    () => read(uid),
    (): Status => "idle",
  );
  const { ready, code, languages, pending, setLanguage } = learning;
  const first = learnableLanguages(learner, languages)[0]?.code ?? null;

  useEffect(() => {
    if (!uid || !ready || code !== null || pending || state !== "idle") return;
    if (!first) {
      // Nothing to pick (no language is open yet): the chooser says so instead of a blank page.
      status.set(uid, "failed");
      emit();
      return;
    }
    status.set(uid, "picking");
    emit();
    void setLanguage(first, { quiet: true }).then((done) => {
      status.set(uid, done ? "done" : "failed");
      emit();
    });
  }, [uid, ready, code, pending, state, first, setLanguage]);

  return null;
}
