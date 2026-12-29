import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { isTrial, type SpokenLanguage } from "@/lib/translate/languages";
import { helloIn } from "./language-facts";
import "./language-sheet.css";

/**
 * What choosing a language does, shown instead of told: the learner's first word («Hallo») and the
 * same word in their language, large and in its own letters. The word changes as soon as another
 * language is looked at. `action` is the one button beside the language's name.
 */
export function LanguageHello({
  language,
  taught,
  done = false,
  action,
}: {
  language: SpokenLanguage;
  /** The language being learned ("de"). */
  taught: string;
  /** Just chosen: the card turns blue for the moment before the list closes. */
  done?: boolean;
  action?: ReactNode;
}) {
  // A language whose greeting we are not sure of says its own name.
  const hello = helloIn(language.code) || language.native;
  const word = helloIn(taught);
  return (
    <div className="uz-lh" data-done={done || undefined}>
      <p className="uz-lh-says" dir="ltr" aria-hidden="true">
        {word && (
          <>
            <span className="uz-lh-taught">{word}</span>
            <ArrowRight size={20} className="uz-lh-arrow" />
          </>
        )}
        <bdi
          key={language.code}
          lang={language.code}
          dir={language.rtl ? "rtl" : "ltr"}
          className="uz-lh-hello"
          data-long={hello.length > 9 || undefined}
        >
          {hello}
        </bdi>
      </p>
      <div className="uz-lh-foot">
        <p className="uz-lh-name">
          <bdi lang={language.code} dir={language.rtl ? "rtl" : "ltr"}>
            {language.native}
          </bdi>
          <span>
            {language.en !== language.native && <span lang="en">{language.en}</span>}
            {isTrial(language.code) && <TrialMark />}
          </span>
        </p>
        {action}
      </div>
    </div>
  );
}

/** Beside a language whose translations have not passed the quality marks yet. */
function TrialMark() {
  const ui = useUiLanguage();
  return <span className="uz-ls-trial">{ui === "ar" ? "تجريبي" : "Trial"}</span>;
}
