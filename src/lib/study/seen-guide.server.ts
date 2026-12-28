// The page a learner has open, built again on the server from the site's own texts and the saved
// translations (nothing is translated here), so a selection is checked against the words that
// learner sees and the browser can never make up lesson text.
import type { GuideContent } from "../guides/guide-content.ts";
import { baseCode, translatedLanguage } from "../translate/languages.ts";
import { taughtName } from "../translate/prompt.ts";
import { translateUnits, type Rpc } from "../translate/translate.server.ts";
import { filledWith, guideDoc } from "../translate/units.ts";
import { needsTranslation, seenGuide, UNTRANSLATED } from "./seen-guide.ts";
import type { StudyLessonData } from "./study-types.ts";

/** The pages to look in, the likeliest first (see resolveSeen). `rpc`: for tests. */
export async function seenPages(
  lesson: StudyLessonData,
  code: string,
  userId: string,
  rpc?: Rpc,
): Promise<GuideContent[]> {
  const { guide } = lesson;
  const target = translatedLanguage(code);
  const before = seenGuide(guide, code, UNTRANSLATED);
  if (!target || baseCode(code) === lesson.lesson.taught || !needsTranslation(guide, code))
    return [before];
  try {
    let call = rpc;
    if (!call) {
      const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      call = (name, args) => (supabaseAdmin as any).rpc(name, args);
    }
    const { first, rest } = guideDoc(guide.content, guide.content_en);
    const saved = await translateUnits(
      [...first, ...rest],
      { target, taught: taughtName(lesson.lesson.taught), userId, translate: false },
      { rpc: call, key: "" },
    );
    const visit = filledWith(new Map(Object.entries(saved.texts)));
    return [seenGuide(guide, code, visit), before];
  } catch (cause) {
    // The tables are not there yet, or could not be read: the learner's page is in English too.
    console.error(
      "Saved translations unavailable",
      String((cause as Error)?.message).slice(0, 200),
    );
    return [before];
  }
}
