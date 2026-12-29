import { learnerText as lt } from "@/lib/learner-language";
import "./guide-skeleton.css";

/** The sheet while its first slide is being put into the learner's language. */
export function GuideSkeleton() {
  return (
    <div className="st-sheet-wait" role="status">
      <span className="sr-only">
        {lt("جاري تجهيز الدرس…", "Getting the lesson ready in your language…")}
      </span>
      <div className="st-sheet-wait-page" aria-hidden="true">
        <i className="is-title" />
        <hr />
        <i />
        <i className="is-short" />
        <i className="is-heading" />
        <div className="st-sheet-wait-table">
          {Array.from({ length: 10 }, (_, cell) => (
            <i key={cell} />
          ))}
        </div>
        <i className="is-heading" />
        <i />
        <i className="is-short" />
      </div>
    </div>
  );
}
