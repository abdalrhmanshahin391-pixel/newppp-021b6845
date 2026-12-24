import type { useEmithAdminTest } from "@/hooks/useEmithAdminTest";
import type { EmithTestReport } from "@/lib/groq-requests";
import { emithToolName } from "@/lib/emith-tool-names";
import { costWords, requestsWords, type Lang } from "@/lib/usage-card";

/**
 * The admin's button beside the top bar's counter: ∞ (no limit) or a test of 500 Emith requests.
 * One press anywhere on it changes to the other side; the filled side is the one in force. It is
 * apart from the counter, whose own press still opens the usage card.
 */
export function AdminEmithSwitch({
  test,
  lang,
}: {
  test: ReturnType<typeof useEmithAdminTest>;
  lang: Lang;
}) {
  if (!test.show) return null;
  const label =
    lang === "ar"
      ? test.on
        ? "تجربة بـ500 طلب شغّالة. اكبس لترجع غير محدود."
        : "غير محدود. اكبس لتجرّب بـ500 طلب."
      : test.on
        ? "Testing with 500 requests. Press to go back to unlimited."
        : "Unlimited. Press to test with 500 requests.";
  return (
    <button
      type="button"
      className="uz-admin-test"
      aria-label={label}
      aria-busy={test.pending}
      title={label}
      onClick={() => void test.toggle()}
    >
      <span className="uz-admin-test-track" dir="ltr" aria-hidden="true">
        <span data-on={!test.on}>∞</span>
        <span data-on={test.on}>500</span>
      </span>
    </button>
  );
}

/** In the card during a test: what the last request took and cost, and the test so far. */
export function AdminEmithReport({
  report,
  usedMilli,
  lang,
}: {
  report: EmithTestReport;
  usedMilli: number;
  lang: Lang;
}) {
  const ar = lang === "ar";
  const last = report.last;
  const requests = (milli: number) =>
    ar ? `${requestsWords(milli, "ar")} طلب` : `${requestsWords(milli)} requests`;
  return (
    <dl className="uz-usage-test">
      <div>
        <dt>{ar ? "آخر طلب" : "Last request"}</dt>
        {last ? (
          <dd>
            <b>
              {last.delivered
                ? requests(last.takenMilli)
                : ar
                  ? "فشل، ما انخصم إشي"
                  : "Failed, nothing taken"}
            </b>
            <span>
              {emithToolName(last.tool, lang)}
              {last.costUsd !== null && (
                <>
                  {" · "}
                  <bdi>{costWords(Number(last.costUsd))}</bdi>
                </>
              )}
            </span>
          </dd>
        ) : (
          <dd>
            <span>
              {ar ? "اطلب إشي من Emith وبيبيّن هون" : "Ask Emith something and it shows here"}
            </span>
          </dd>
        )}
      </div>
      {report.answers > 0 && (
        <div>
          <dt>{ar ? "من أول التجربة" : "This test"}</dt>
          <dd>
            <b>{requests(usedMilli)}</b>
            <span>
              {ar
                ? `${report.answers.toLocaleString("ar-JO")} جواب`
                : `${report.answers} ${report.answers === 1 ? "answer" : "answers"}`}
              {" · "}
              <bdi>{costWords(Number(report.costUsd))}</bdi>
            </span>
          </dd>
        </div>
      )}
    </dl>
  );
}
