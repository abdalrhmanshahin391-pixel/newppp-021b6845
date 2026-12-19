// The two dark pills at the top of a book page: «ترجم الصفحة» (the whole page in Arabic for 10
// Emith requests; once translated, «الأصل | العربية») and «فهّمني الصفحة» (Dec 19 2026: the whole
// page explained simply in Emith's column for 3 requests). Styles: `.bkr-trans` in book-reader.css.
import { Languages, Lightbulb, Loader2 } from "lucide-react";
import { PAGE_TRANSLATION_COST } from "@/lib/book-page-translation";
import { PAGE_EXPLAIN_COST } from "@/lib/book-helper-prompt";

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
  return (
    <div className="bkr-trans" dir="rtl">
      {translation === "ready" ? (
        <div
          className="bkr-trans-seg"
          role="group"
          aria-label="لغة الصفحة"
          data-on={showArabic ? "ar" : "original"}
        >
          <span className="bkr-trans-thumb" aria-hidden="true" />
          <button type="button" aria-pressed={!showArabic} onClick={() => onShowArabic(false)}>
            الأصل
          </button>
          <button type="button" aria-pressed={showArabic} onClick={() => onShowArabic(true)}>
            العربية
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="bkr-trans-go"
          disabled={translation === "loading"}
          onClick={onTranslate}
          title={`تترجم الصفحة كاملة للعربي، وتحسب ${PAGE_TRANSLATION_COST} طلبات من إيمث`}
        >
          <span className="bkr-trans-icon" aria-hidden="true">
            {translation === "loading" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Languages size={14} />
            )}
          </span>
          <span>{translation === "loading" ? "عم تترجم…" : "ترجم الصفحة"}</span>
          {translation !== "loading" && (
            <small>{PAGE_TRANSLATION_COST.toLocaleString("ar-EG")} طلبات</small>
          )}
        </button>
      )}
      <button
        type="button"
        className="bkr-trans-go bkr-explain-go"
        disabled={explaining}
        onClick={onExplain}
        title={`إيمث بتشرحلك الصفحة كلها ببساطة، وتحسب ${PAGE_EXPLAIN_COST} طلبات`}
      >
        <span className="bkr-trans-icon" aria-hidden="true">
          {explaining ? <Loader2 size={14} className="animate-spin" /> : <Lightbulb size={14} />}
        </span>
        <span>{explaining ? "عم تشرح…" : "فهّمني الصفحة"}</span>
        {!explaining && <small>{PAGE_EXPLAIN_COST.toLocaleString("ar-EG")} طلبات</small>}
      </button>
    </div>
  );
}
