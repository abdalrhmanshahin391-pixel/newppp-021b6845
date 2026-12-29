import { useMemo } from "react";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useSiteTranslation } from "@/hooks/useSiteTranslation";
import { pathTitleIn, titleNeedsTranslation } from "@/lib/path-titles-en";
import { hasArabic, splitTitle } from "@/lib/translate/units";

export type StopName = { title: string; language: string };

/**
 * A stop's title at the top of its own page, in the learner's language as soon as it is there. A
 * name that is only in Arabic is left out until then ("A1-U01-W1"), but for an English reader, who
 * sees it as before.
 */
export function useStopTitle(itemId: string, stop: StopName | undefined): string {
  const { code } = useLearnerLanguage();
  const title = stop?.title ?? "";
  const { visit } = useSiteTranslation("titles", itemId, {
    enabled: titleNeedsTranslation(title, code, stop?.language),
  });
  return useMemo(() => {
    const shown = pathTitleIn(title, code, stop?.language, visit);
    if (code === "ar" || code === "en" || shown !== title || !hasArabic(title)) return shown;
    return splitTitle(title).code.replace(" · ", "");
  }, [code, stop?.language, title, visit]);
}
