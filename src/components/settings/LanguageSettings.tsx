import { LearningRow, YourLanguageRow } from "@/components/language/LanguageRows";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsGroup } from "./SettingsControls";

/**
 * Settings → Languages: the language the learner speaks («لغتك») and the one being learned. Uzywa
 * starts in the first and follows what the learner speaks, so there is no row for it. The site itself
 * is always in English (no switch). Each saves the moment it is picked.
 */
export function LanguageSettings({ lang }: { lang: SettingsLang }) {
  return (
    <SettingsGroup
      note={t(
        lang,
        "Lessons, books and translations come in your language. Uzywa starts in it too, then follows the language you speak.",
        "الدروس والكتب والترجمة بتطلع بلغتك. ويوزيوا بتبدأ فيها، وبعدها بتمشي مع اللغة اللي بتحكيها.",
      )}
    >
      <YourLanguageRow />
      <LearningRow />
    </SettingsGroup>
  );
}
