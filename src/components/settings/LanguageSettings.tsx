import { LanguagePicker } from "@/components/language/LanguagePicker";
import { LearnerLanguagePicker } from "@/components/language/LearnerLanguagePicker";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsRow } from "./SettingsControls";

/**
 * Settings → Languages: the learner's own language («لغتك», what Uzywa explains and translates
 * in) and the language being learned. The site itself is always in English (no switch). Each saves on its own,
 * the moment it is picked, so this section has nothing to save and never blocks leaving.
 */
export function LanguageSettings({ lang }: { lang: SettingsLang }) {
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
    </div>
  );
}
