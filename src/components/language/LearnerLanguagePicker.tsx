import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { LanguageHello } from "@/components/language/LanguageHello";
import { LanguageSheet, WrittenForYouNote } from "@/components/language/LanguageSheet";
import {
  isWrittenForYou,
  useDeviceCountry,
  useDeviceLanguages,
  useLearnerChoice,
} from "@/components/language/useLearnerChoice";
import { suggestedLanguages } from "@/components/language/language-choice";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { SPOKEN_LANGUAGES, spokenLanguage } from "@/lib/translate/languages";
import "./language-sheet.css";

/** Chips beside the card; every other language is behind the last one. */
const CHIPS = 5;

/**
 * «لغتك»: the language the learner speaks, so explanations, translations and Uzywa's help come in
 * it. A card says hello in the one they have; the likely others are chips a tap away, and every
 * language is in the list behind the last chip. Choosing the language being learned moves the
 * learner to another one (English speakers learn German here). The site itself stays in English
 * whatever is picked here.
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
  const country = useDeviceCountry();
  const learning = useLearningLanguage();
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const value = chosen || !firstTime ? code : null;
  // The chips keep their places when one is picked; one from the full list joins at the end.
  const languages = useMemo(() => {
    const few = suggestedLanguages(device, country, null).slice(0, CHIPS);
    const own = value && !few.some((one) => one.code === value) ? spokenLanguage(value) : null;
    return own ? [...few, own] : few;
  }, [device, country, value]);
  const shown = (value && spokenLanguage(value)) || languages[0];
  const text = (en: string, ar: string) => (ui === "ar" ? ar : en);

  async function pick(next: string) {
    if (next !== value) await choose(next);
    onChosen?.(next);
  }

  return (
    <div className="uz-lp">
      <LanguageHello
        language={shown}
        taught={learning.code ?? "de"}
        action={
          value ? undefined : (
            <button
              type="button"
              className="uz-lh-go"
              disabled={busy}
              aria-label={text(`Choose ${shown.en}`, `اختر ${shown.native}`)}
              onClick={() => void pick(shown.code)}
            >
              {text("Choose", "اختر")}
            </button>
          )
        }
      />
      <div role="radiogroup" aria-label={text("Your language", "لغتك")} className="uz-lp-chips">
        {languages.map((language) => (
          <button
            key={language.code}
            type="button"
            role="radio"
            aria-checked={language.code === value}
            data-value={language.code}
            title={language.en}
            disabled={busy}
            onClick={() => void pick(language.code)}
          >
            <bdi lang={language.code} dir={language.rtl ? "rtl" : "ltr"}>
              {language.native}
            </bdi>
          </button>
        ))}
      </div>
      <button
        ref={more}
        type="button"
        aria-haspopup="dialog"
        disabled={busy}
        onClick={() => setOpen(true)}
        className="uz-lp-more"
      >
        <Search size={18} aria-hidden="true" />
        <span>{text("Another language", "لغة ثانية")}</span>
        <small>
          {text(`${SPOKEN_LANGUAGES.length} languages`, `${SPOKEN_LANGUAGES.length} لغة`)}
        </small>
      </button>
      {value && isWrittenForYou(value) ? <WrittenForYouNote className="uz-lp-note" /> : null}
      <p role="status" aria-live="polite" className="uz-lp-note empty:hidden">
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
