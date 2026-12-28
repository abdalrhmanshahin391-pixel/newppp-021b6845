import { useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Languages } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { LanguageSheet, TrialMark, WrittenForYouNote } from "@/components/language/LanguageSheet";
import {
  isWrittenForYou,
  useDeviceLanguages,
  useLearnerChoice,
} from "@/components/language/useLearnerChoice";
import { suggestedLanguages } from "@/components/language/language-choice";
import {
  SPOKEN_LANGUAGES,
  baseCode,
  isTrial,
  type SpokenLanguage,
} from "@/lib/translate/languages";

type Ui = "en" | "ar";

const text = (ui: Ui, en: string, ar: string) => (ui === "ar" ? ar : en);

const ROW =
  "flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-start transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40";
const GLYPH =
  "grid size-8 shrink-0 place-items-center rounded-full bg-[var(--pp-ink)] text-[13px] font-bold text-white";

/**
 * «لغتك»: the language the learner speaks, so explanations, translations and Uzywa's help come in
 * it. The likely ones are a tap away (the device's own languages, Arabic and English, and the one
 * chosen), every other one is in the full list behind the last row. Choosing the language being
 * learned moves the learner to another one (English speakers learn German here). The site itself
 * stays in English whatever is picked here.
 */
export function LearnerLanguagePicker({
  onChosen,
  firstTime = false,
}: {
  onChosen?: (code: string) => void;
  /** The first-time chooser: nothing is ticked until the learner picks (Arabic is only a default). */
  firstTime?: boolean;
}) {
  const ui = useUiLanguage();
  const { code, chosen, choose, announce, busy } = useLearnerChoice();
  const device = useDeviceLanguages();
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const value = chosen || !firstTime ? code : null;
  const languages = useMemo(() => suggestedLanguages(device, value), [device, value]);

  async function pick(next: string) {
    setOpen(false);
    if (next !== value) await choose(next);
    onChosen?.(next);
  }

  const row = (language: SpokenLanguage) => {
    const selected = language.code === value;
    return (
      <button
        key={language.code}
        type="button"
        role="radio"
        aria-checked={selected}
        data-value={language.code}
        disabled={busy}
        onClick={() => void pick(language.code)}
        className={`${ROW} ${
          selected
            ? "border-[var(--pp-accent)] bg-[var(--pp-accent-soft)]"
            : "border-[var(--pp-ink)] bg-white hover:bg-[var(--pp-accent-soft)]"
        }`}
      >
        <span aria-hidden="true" className={GLYPH}>
          {language.code === "ar" ? "ع" : baseCode(language.code).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[18px] font-bold leading-snug">
            <bdi lang={language.code} dir={language.rtl ? "rtl" : "ltr"}>
              {language.native}
            </bdi>
          </span>
          <span className="mt-0.5 block text-[14px] leading-snug text-[var(--pp-muted)]">
            {text(ui, `Explanations in ${language.en}`, `الشرح بلغة ${language.native}`)}
          </span>
        </span>
        {isTrial(language.code) && <TrialMark />}
        <span className="grid size-6 place-items-center" aria-hidden="true">
          {selected ? <Check size={20} className="text-[var(--pp-accent-text)]" /> : null}
        </span>
      </button>
    );
  };

  return (
    <div>
      <div
        role="radiogroup"
        aria-label={text(ui, "Your language", "لغتك")}
        className="grid max-w-xl gap-3"
      >
        {languages.map(row)}
      </div>
      <button
        ref={more}
        type="button"
        aria-haspopup="dialog"
        disabled={busy}
        onClick={() => setOpen(true)}
        className={`${ROW} mt-3 max-w-xl border-[var(--pp-line)] bg-white hover:bg-[var(--pp-accent-soft)]`}
      >
        <span aria-hidden="true" className={GLYPH}>
          <Languages size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold leading-snug">
            {text(ui, "Another language", "لغة ثانية")}
          </span>
          <span className="mt-0.5 block text-[14px] leading-snug text-[var(--pp-muted)]">
            {text(
              ui,
              `Choose from ${SPOKEN_LANGUAGES.length} languages`,
              `اختر من ${SPOKEN_LANGUAGES.length} لغة`,
            )}
          </span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="rtl:rotate-180" />
      </button>
      {value && isWrittenForYou(value) ? (
        <WrittenForYouNote className="mt-3 max-w-xl text-[14px] leading-normal text-[var(--pp-muted)]" />
      ) : null}
      <p
        role="status"
        aria-live="polite"
        className="mt-3 text-[14px] text-[var(--pp-muted)] empty:hidden"
      >
        {announce}
      </p>
      <LanguageSheet
        open={open}
        onOpenChange={setOpen}
        value={value}
        onChoose={(next) => void pick(next)}
        // Safari does not focus a button that was tapped, so it cannot be found again by itself.
        onReturnFocus={() => more.current?.focus()}
      />
    </div>
  );
}
