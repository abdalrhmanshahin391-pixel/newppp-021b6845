import { useMemo, useState, useSyncExternalStore } from "react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { learningAfterLearnerChange } from "@/lib/learner-language";
import { spokenLanguage } from "@/lib/translate/languages";
import { deviceLanguages } from "./language-choice";
import { countryOfClock } from "./language-facts";

const subscribe = (onChange: () => void) => {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
};
const tags = () => (navigator.languages ?? [navigator.language]).join(",");

/** The languages this device is set to, as far as they are on the list. */
export function useDeviceLanguages() {
  const wanted = useSyncExternalStore(subscribe, tags, () => "");
  return useMemo(() => deviceLanguages(wanted.split(",")), [wanted]);
}

/** The country the device is set to (its clock, else its language's own): only to order the list. */
export function useDeviceCountry(): string | null {
  const wanted = useSyncExternalStore(subscribe, tags, () => "");
  return useMemo(() => {
    if (!wanted) return null;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    return countryOfClock(zone) ?? /-([A-Z]{2})(?:$|[-,])/.exec(wanted)?.[1] ?? null;
  }, [wanted]);
}

/**
 * Changing «Your language», for every place that offers it: the choice is saved, someone learning
 * the language they now speak moves to another one (an English speaker learns German here), and
 * `announce` says what changed.
 */
export function useLearnerChoice() {
  const ui = useUiLanguage();
  const { code, chosen, setValue } = useLearnerLanguage();
  const learning = useLearningLanguage();
  const [announce, setAnnounce] = useState("");

  async function choose(next: string) {
    const language = spokenLanguage(next);
    if (!language) return;
    setValue(next);
    const move = learningAfterLearnerChange(next, learning.code, learning.languages);
    const moved = move ? await learning.setLanguage(move) : false;
    const learns = moved ? learning.languages.find((item) => item.code === move) : null;
    setAnnounce(
      ui === "ar"
        ? `يوزيوا رح تشرحلك بلغة ${language.native}${learns ? `، وصرت تتعلّم ${learns.name_ar}` : ""}.`
        : `Uzywa will explain in ${language.en}.${learns ? ` You're now learning ${learns.name_en}.` : ""}`,
    );
  }

  return { code, chosen, choose, announce, busy: learning.pending !== null };
}

/** True for the languages the model writes in (Arabic and English have their own written lessons). */
export const isWrittenForYou = (code: string) => code !== "ar" && code !== "en";
