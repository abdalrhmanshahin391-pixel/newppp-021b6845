// Where shadowing progress is kept: one `rita_` value per learning language, so it follows the
// learner's account to their other devices like the flashcards do (cloud-sync.ts).
import { langKey } from "@/lib/language-scope";
import type { Mark, Marks } from "./progress.ts";

const KEY = "rita_shadowing";

const isMark = (value: unknown): value is Mark =>
  Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n));

export function readMarks(): Marks {
  if (typeof window === "undefined") return {};
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(langKey(KEY)) ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).filter(([, mark]) => isMark(mark))) as Marks;
  } catch {
    return {};
  }
}

/** Saves one card's new mark on top of what is stored now (another tab may have saved since). */
export function saveMark(key: string, mark: Mark): Marks {
  const marks = { ...readMarks(), [key]: mark };
  try {
    window.localStorage.setItem(langKey(KEY), JSON.stringify(marks));
  } catch {
    /* storage full or blocked: the mark still counts for this visit */
  }
  return marks;
}
