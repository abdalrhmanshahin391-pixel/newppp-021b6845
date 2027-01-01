/**
 * The language Uzywa explains in, chosen on the website. It is separate from the language being
 * learned (see learning-language.ts): a learner of German can have the explanations in their own
 * language or in English. "automatic" keeps Uzywa's old behaviour (she follows the language the learner speaks).
 *
 * The choice is a `rita_*` key in localStorage, which the cloud sync already mirrors to the
 * account, so it follows the learner to another device without a database change. It is sent to
 * the voice worker when a conversation starts and, if it changes during one, as a live message;
 * calls are held in Arabic or English, so the worker is told "en" for every other language.
 */
import { spokenLanguage } from "./translate/languages.ts";

/** "automatic", or the code of any language on the list (translate/languages.ts). */
export type ExplanationLanguage = "automatic" | "ar" | "en" | (string & {});

/**
 * The few a learner is shown in a conversation: as they speak, their own language, and English
 * beside it, and the one they picked in Settings (any language of the list) when it is another.
 */
export function explanationChoices(
  learner: string,
  current: ExplanationLanguage = "automatic",
): ExplanationLanguage[] {
  const few = learner === "en" ? ["automatic", "ar", "en"] : ["automatic", learner, "en"];
  return [...new Set([...few, current])];
}

/** What a call understands. */
export function spokenExplanation(value: ExplanationLanguage): "automatic" | "ar" | "en" {
  if (value === "automatic") return "automatic";
  return value === "ar" ? "ar" : "en";
}

/** Shared by every learning language, so it is not one of the per-language study-kit keys. */
export const EXPLANATION_STORAGE_KEY = "rita_explanation_language";

/** Same page, another tab or the cloud sync: anything that can change the stored value. */
export const EXPLANATION_CHANGED_EVENT = "rita-explanation-language";

export function parseExplanationLanguage(raw: unknown): ExplanationLanguage {
  let value = raw;
  if (typeof raw === "string") {
    // The cloud sync stores values as JSON ("ar" with quotes); a plain ar is accepted too.
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
  }
  return spokenLanguage(value)?.code ?? "automatic";
}

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function readExplanationLanguage(storage: ReadableStorage | null): ExplanationLanguage {
  try {
    return parseExplanationLanguage(storage?.getItem(EXPLANATION_STORAGE_KEY) ?? null);
  } catch {
    return "automatic";
  }
}

export function writeExplanationLanguage(
  storage: WritableStorage | null,
  value: ExplanationLanguage,
): void {
  try {
    storage?.setItem(EXPLANATION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* a private window or a full device: the choice still applies to this page */
  }
}

/** What the page tells the running worker when the choice changes during a conversation. */
export function settingsMessage(value: ExplanationLanguage) {
  return {
    type: "rita-settings" as const,
    data: { explanationLanguage: spokenExplanation(value) },
  };
}

type Ui = "en" | "ar";

export function explanationLabel(value: ExplanationLanguage, ui: Ui): string {
  const language = spokenLanguage(value);
  if (language) return language.native;
  return ui === "ar" ? "حسب كلامي" : "Like I speak";
}

/**
 * One short line about what the choice does, said in the words of the page: for the languages a
 * call is held in (ExplanationLanguageControl words the others itself).
 */
export function explanationHint(value: ExplanationLanguage, ui: Ui, live: boolean): string {
  const when = live ? (ui === "ar" ? "من ردّها الجاي" : "from her next answer") : "";
  if (ui === "ar") {
    if (value === "automatic") return `يوزيوا بتجاوب بلغة كلامك${live ? ` ${when}` : ""}.`;
    const name = value === "ar" ? "بالعربي" : "بالإنجليزي";
    return `يوزيوا بتشرح ${name}${live ? ` ${when}` : ""}. العبارات اللي بتتعلمها بتضل بلغتها.`;
  }
  if (value === "automatic")
    return `Uzywa answers in the language you speak${live ? ` ${when}` : ""}.`;
  const name = value === "ar" ? "Arabic" : "English";
  return `Uzywa explains in ${name}${live ? ` ${when}` : ""}. The phrases you learn stay in their own language.`;
}

/** Arrow keys move the choice in a radio group; left and right swap in a right-to-left page. */
export function nextExplanationIndex(
  index: number,
  key: string,
  rtl: boolean,
  count = 3,
): number | null {
  const step =
    key === "ArrowDown"
      ? 1
      : key === "ArrowUp"
        ? -1
        : key === "ArrowRight"
          ? rtl
            ? -1
            : 1
          : key === "ArrowLeft"
            ? rtl
              ? 1
              : -1
            : 0;
  if (!step) return null;
  return (index + step + count) % count;
}

/**
 * What to show when the page reads the stored choice. The account sync clears the device copy and
 * then pulls the account's, so for a moment the key can be missing although the learner chose. A
 * missing key therefore keeps what this page already showed for the same account, and only means
 * "automatic" when nothing was shown yet (or the account changed).
 */
export function pickExplanation(
  raw: string | null,
  memory: { value: ExplanationLanguage; account: string | null } | null,
  account: string | null,
): ExplanationLanguage {
  if (raw !== null) return parseExplanationLanguage(raw);
  return memory && memory.account === account ? memory.value : "automatic";
}
