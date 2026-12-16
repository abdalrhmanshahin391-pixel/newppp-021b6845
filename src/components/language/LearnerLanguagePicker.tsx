import { useState } from "react";
import { Check } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import {
  LEARNER_LANGUAGES,
  learningAfterLearnerChange,
  type LearnerLanguage,
} from "@/lib/learner-language";

type Ui = "en" | "ar";

const text = (ui: Ui, en: string, ar: string) => (ui === "ar" ? ar : en);

const OPTIONS: Record<LearnerLanguage, { native: string; en: string; ar: string; glyph: string }> =
  {
    ar: { native: "العربية", en: "Arabic", ar: "العربية", glyph: "ع" },
    en: { native: "English", en: "English", ar: "الإنجليزية", glyph: "EN" },
  };

/**
 * «لغتك»: the language the learner speaks, so explanations, translations and Uzywa's help come in
 * it. A radio list of two, in the style of the learning-language picker. Choosing English moves
 * an English learner to German (English speakers learn German here) and offers to show the site
 * in English too; the site's language is never changed without asking.
 */
export function LearnerLanguagePicker({
  onChosen,
  firstTime = false,
}: {
  onChosen?: (value: LearnerLanguage) => void;
  /** The first-time chooser: nothing is ticked until the learner picks (Arabic is only a default). */
  firstTime?: boolean;
}) {
  const ui = useUiLanguage();
  const { setLang } = useLang();
  const { value, chosen, setValue } = useLearnerLanguage();
  const learning = useLearningLanguage();
  const [announce, setAnnounce] = useState("");
  const [offerSite, setOfferSite] = useState(false);

  async function choose(next: LearnerLanguage) {
    if (next === value && (chosen || !firstTime)) {
      onChosen?.(next);
      return;
    }
    setValue(next);
    const move = learningAfterLearnerChange(next, learning.code, learning.languages);
    let moved = false;
    if (move) moved = await learning.setLanguage(move);
    const moveName = learning.languages.find((l) => l.code === move);
    setAnnounce(
      next === "en"
        ? moved && moveName
          ? text(
              ui,
              `Uzywa will explain in English. You're now learning ${moveName.name_en}.`,
              `يوزيوا رح تشرحلك بالإنجليزي، وصرت تتعلّم ${moveName.name_ar}.`,
            )
          : text(ui, "Uzywa will explain in English.", "يوزيوا رح تشرحلك بالإنجليزي.")
        : text(ui, "Uzywa will explain in Arabic.", "يوزيوا رح تشرحلك بالعربي."),
    );
    setOfferSite(next !== ui);
    onChosen?.(next);
  }

  return (
    <div>
      <div
        role="radiogroup"
        aria-label={text(ui, "Your language", "لغتك")}
        className="grid max-w-xl gap-3"
      >
        {LEARNER_LANGUAGES.map((option) => {
          const info = OPTIONS[option];
          const selected = option === value && (chosen || !firstTime);
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              data-value={option}
              disabled={learning.pending !== null}
              onClick={() => void choose(option)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-start transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
                selected
                  ? "border-[var(--pp-accent)] bg-[var(--pp-accent-soft)]"
                  : "border-[var(--pp-ink)] bg-white hover:bg-[var(--pp-accent-soft)]"
              }`}
            >
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--pp-ink)] text-[13px] font-bold text-white"
              >
                {info.glyph}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[18px] font-bold leading-tight">
                  <bdi lang={option}>{info.native}</bdi>
                </span>
                <span className="mt-0.5 block truncate text-[14px] text-[var(--pp-muted)]">
                  {option === "ar"
                    ? text(ui, "Explanations in Arabic", "الشرح بالعربي")
                    : text(ui, "Explanations in English", "الشرح بالإنجليزي")}
                </span>
              </span>
              <span className="grid size-6 place-items-center" aria-hidden="true">
                {selected ? <Check size={20} className="text-[var(--pp-accent-text)]" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p
        role="status"
        aria-live="polite"
        className="mt-3 text-[14px] text-[var(--pp-muted)] empty:hidden"
      >
        {announce}
      </p>
      {offerSite ? (
        <button
          type="button"
          className="rita-btn rita-btn-soft rita-btn-sm mt-2"
          onClick={() => {
            setLang(value);
            setOfferSite(false);
          }}
        >
          {value === "en" ? "Show the site in English too" : "اعرض الموقع بالعربي كمان"}
        </button>
      ) : null}
    </div>
  );
}
