import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import {
  MAX_DAILY_USD,
  type LessonTranslations as View,
  type LessonTranslationsAnswer,
} from "@/lib/lesson-translations-admin";

const dollars = (n: number) => `$${n.toFixed(n > 0 && n < 1 ? 4 : 2)}`;
const FAILED = { ok: false as const, message: "ما انحفظ. جرّب كمان مرة." };

/**
 * Admins: the lessons' translations into the learners' languages (each text once, kept for
 * everyone): on or off, the most a day may cost, what it cost, and the texts each language has.
 */
export function LessonTranslations({
  read,
  save,
}: {
  read: () => Promise<LessonTranslationsAnswer>;
  save: (next: { enabled: boolean; dailyUsd: number }) => Promise<LessonTranslationsAnswer>;
}) {
  const [view, setView] = useState<View | null>(null);
  const [problem, setProblem] = useState("");
  const [daily, setDaily] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  function show(answer: LessonTranslationsAnswer) {
    setProblem(answer.ok ? "" : answer.message);
    if (!answer.ok) return;
    setView(answer.view);
    setDaily(String(answer.view.dailyUsd));
  }

  useEffect(() => {
    let live = true;
    void read()
      .catch(() => ({ ok: false as const, message: "ما قدرنا نقرأ ترجمات الدروس هلأ." }))
      .then((answer) => {
        if (live) show(answer);
      });
    return () => {
      live = false;
    };
  }, [read]);

  async function change(next: { enabled: boolean; dailyUsd: number }) {
    setState("saving");
    const answer = await save(next).catch(() => FAILED);
    show(answer);
    setState(answer.ok ? "saved" : "idle");
  }

  const limit = Number(daily);
  const valid = daily.trim() !== "" && limit >= 0 && limit <= MAX_DAILY_USD;

  return (
    <section
      dir="rtl"
      aria-labelledby="lesson-translations"
      className="mx-auto flex max-w-6xl flex-col gap-3 px-5 pb-12"
    >
      <header className="flex flex-col gap-1">
        <h2 id="lesson-translations" className="text-lg font-bold text-[#121117]">
          ترجمات الدروس
        </h2>
        <p className="text-sm leading-6 text-[#55556a]">
          كل نص بيترجم مرة وحدة، أول ما يفتحه متعلّم بلغته، وبعدها بينحفظ للكل. طلبات المتعلّم ما
          بتنخصم.
        </p>
      </header>
      {problem && (
        <p role="alert" className="rounded-xl bg-[#fdecea] p-3 text-sm leading-6 text-[#b42318]">
          {problem}
        </p>
      )}
      {!view && !problem && (
        <p role="status" className="flex items-center gap-2 text-sm text-[#55556a]">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" /> جاري التحميل…
        </p>
      )}
      {view && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "اليوم", value: dollars(view.todayUsd) },
              { label: "هالشهر", value: dollars(view.monthUsd) },
              { label: "أكثر إشي باليوم", value: dollars(view.dailyUsd) },
              { label: "لغات فيها ترجمات", value: String(view.languages.length) },
            ].map((figure) => (
              <div key={figure.label} className="rounded-xl border-2 border-black/10 bg-white p-3">
                <p className="text-[12px] text-[#55556a]">{figure.label}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#121117]" dir="ltr">
                  {figure.value}
                </p>
              </div>
            ))}
          </div>
          {view.enabled && view.todayUsd >= view.dailyUsd && (
            <p className="text-[13px] text-[#b42318]">
              وصلنا حد اليوم: الجديد بيبين بالإنجليزي لحد بكرا، واللي محفوظ بيضل يبين بلغته.
            </p>
          )}
          <form
            className="flex flex-col gap-3 rounded-xl border-2 border-black/10 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid) void change({ enabled: view.enabled, dailyUsd: limit });
            }}
          >
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#121117]">
              <input
                type="checkbox"
                className="size-5 accent-[#121117]"
                checked={view.enabled}
                disabled={state === "saving"}
                onChange={(event) =>
                  void change({ enabled: event.target.checked, dailyUsd: view.dailyUsd })
                }
              />
              الترجمة شغّالة
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-[12px] text-[#55556a]">
                أكثر إشي باليوم ($)
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={MAX_DAILY_USD}
                  step="0.01"
                  dir="ltr"
                  className="min-h-11 w-32 rounded-lg border-2 border-black/10 px-2 text-base text-[#121117]"
                  value={daily}
                  onChange={(event) => {
                    setDaily(event.target.value);
                    setState("idle");
                  }}
                />
              </label>
              <button
                type="submit"
                disabled={!valid || state === "saving"}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#121117] px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {state === "saving" ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save size={16} aria-hidden="true" />
                )}
                احفظ الحد
              </button>
              <p role="status" className="text-[12px] text-[#55556a]">
                {state === "saved" ? "انحفظ." : ""}
              </p>
            </div>
          </form>
          {view.languages.length ? (
            <ul className="flex flex-wrap gap-2">
              {view.languages.map((language) => (
                <li
                  key={language.code}
                  className="rounded-full border-2 border-black/10 bg-white px-3 py-1 text-[13px] text-[#121117]"
                >
                  <bdi>{language.name}</bdi>{" "}
                  <b className="tabular-nums">{language.texts.toLocaleString("en-US")}</b> نص
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#55556a]">ما في نصوص محفوظة لسا.</p>
          )}
        </>
      )}
    </section>
  );
}
