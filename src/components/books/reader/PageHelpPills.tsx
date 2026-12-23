// The two dark pills at the top of a book page: «ترجم الصفحة» (the whole page in Arabic for 10
// Emith requests; once translated, «الأصل | العربية») and «فهّمني الصفحة» (Dec 19 2026: the whole
// page explained simply in Emith's column for 3 requests). Styles: `.bkr-trans` in book-reader.css.
import { Languages, Lightbulb, Loader2 } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";

type Ui = "en" | "ar";
const text = (ui: Ui, en: string, ar: string) => (ui === "ar" ? ar : en);

export function PageHelpPills({
  translation,
  showArabic,
  onShowArabic,
  onTranslate,
  explaining,
  onExplain,
}: {
  /** This page's translation: none yet, on its way, or ready. */
  translation: "loading" | "ready" | null;
  showArabic: boolean;
  onShowArabic: (arabic: boolean) => void;
  onTranslate: () => void;
  /** This page is being explained. */
  explaining: boolean;
  onExplain: () => void;
}) {
  const ui = useUiLanguage();
  const t = (en: string, ar: string) => text(ui, en, ar);
  // The pills keep their right-to-left order (the switch's thumb slides by it); each button's own
  // words read in the site's direction.
  const dir = ui === "ar" ? "rtl" : "ltr";
  return (
    <div className="bkr-trans" dir="rtl">
      {translation === "ready" ? (
        <div
          className="bkr-trans-seg"
          role="group"
          aria-label={t("Page language", "لغة الصفحة")}
          data-on={showArabic ? "ar" : "original"}
        >
          <span className="bkr-trans-thumb" aria-hidden="true" />
          <button type="button" aria-pressed={!showArabic} onClick={() => onShowArabic(false)}>
            {t("Original", "الأصل")}
          </button>
          <button type="button" aria-pressed={showArabic} onClick={() => onShowArabic(true)}>
            {t("Arabic", "العربية")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="bkr-trans-go"
          disabled={translation === "loading"}
          onClick={onTranslate}
          dir={dir}
          title={t(
            "Translates the whole page into Arabic; it counts against your Emith requests by its length",
            "تترجم الصفحة كاملة للعربي، وبتنحسب من طلبات إيمث حسب طولها",
          )}
        >
          <span className="bkr-trans-icon" aria-hidden="true">
            {translation === "loading" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Languages size={14} />
            )}
          </span>
          <span>
            {translation === "loading"
              ? t("Translating…", "عم تترجم…")
              : t("Translate page", "ترجم الصفحة")}
          </span>
          {translation !== "loading" && <small>{t("by length", "حسب الطول")}</small>}
        </button>
      )}
      <button
        type="button"
        className="bkr-trans-go bkr-explain-go"
        disabled={explaining}
        onClick={onExplain}
        dir={dir}
        title={t(
          "Emith explains the whole page simply; it counts by the length of the explanation",
          "إيمث بتشرحلك الصفحة كلها ببساطة، وبتنحسب حسب طول الشرح",
        )}
      >
        <span className="bkr-trans-icon" aria-hidden="true">
          {explaining ? <Loader2 size={14} className="animate-spin" /> : <Lightbulb size={14} />}
        </span>
        <span>
          {explaining ? t("Explaining…", "عم تشرح…") : t("Explain page", "فهّمني الصفحة")}
        </span>
        {!explaining && <small>{t("by length", "حسب الطول")}</small>}
      </button>
    </div>
  );
}
