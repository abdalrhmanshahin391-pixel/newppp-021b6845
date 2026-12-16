import { useLang } from "@/components/LanguageProvider";
import { LanguagePicker } from "@/components/language/LanguagePicker";
import { LearnerLanguagePicker } from "@/components/language/LearnerLanguagePicker";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsRow } from "./SettingsControls";

/**
 * Settings → Languages: the learner's own language («لغتك», what Uzywa explains and translates
 * in), the language being learned and the language the site is shown in. Each saves on its own,
 * the moment it is picked, so this section has nothing to save and never blocks leaving.
 */
export function LanguageSettings({ lang }: { lang: SettingsLang }) {
  const { setLang } = useLang();
  return (
    <div>
      <SettingsRow
        label={t(lang, "Your language", "لغتك")}
        hint={t(
          lang,
          "Uzywa explains, translates and builds your flashcards in it. Words in the language you learn stay as they are.",
          "يوزيوا بتشرح وبتترجم وبتعمل بطاقاتك فيها. الكلمات باللغة اللي بتتعلمها بتضل زي ما هي.",
        )}
      >
        <LearnerLanguagePicker />
      </SettingsRow>
      <SettingsRow
        label={t(lang, "Learning", "بتتعلّم")}
        hint={t(
          lang,
          "Your cards, lessons and conversations stay separate for each language.",
          "بطاقاتك ودروسك ومحادثاتك بتنفصل لكل لغة.",
        )}
      >
        <LanguagePicker />
      </SettingsRow>
      <SettingsRow
        label={t(lang, "Site language", "لغة الموقع")}
        hint={t(lang, "Menus, buttons and pages.", "القوائم والأزرار والصفحات.")}
      >
        <div
          role="radiogroup"
          aria-label={t(lang, "Site language", "لغة الموقع")}
          className="flex flex-wrap gap-2"
        >
          {(["ar", "en"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={lang === option}
              onClick={() => setLang(option)}
              className={`rita-btn rita-btn-sm ${lang === option ? "rita-btn-primary" : "rita-btn-soft"}`}
            >
              <bdi lang={option}>{option === "ar" ? "العربية" : "English"}</bdi>
            </button>
          ))}
        </div>
      </SettingsRow>
    </div>
  );
}
