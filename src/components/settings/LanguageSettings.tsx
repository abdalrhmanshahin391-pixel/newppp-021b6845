import { ExplainsInRow, LearningRow, YourLanguageRow } from "@/components/language/LanguageRows";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsGroup } from "./SettingsControls";

/**
 * Settings → Languages: the language the learner speaks («لغتك»), the one Uzywa explains in and the
 * one being learned. The site itself is always in English (no switch). Each saves on its own, the
 * moment it is picked, so there is nothing to save here.
 */
export function LanguageSettings({ lang }: { lang: SettingsLang }) {
  return (
    <SettingsGroup
      note={t(
        lang,
        "Lessons, books and translations come in your language. Uzywa’s own answers come in the one she explains in.",
        "الدروس والكتب والترجمة بتطلع بلغتك. أجوبة يوزيوا نفسها بتطلع باللغة اللي بتشرح فيها.",
      )}
    >
      <YourLanguageRow />
      <ExplainsInRow />
      <LearningRow />
    </SettingsGroup>
  );
}
