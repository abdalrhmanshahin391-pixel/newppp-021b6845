import { useRef, useState } from "react";
import { Loader2, Play, PlayCircle } from "lucide-react";
import {
  EMITH_COMPARE_CASES,
  EMITH_COMPARE_CHANGED,
  type EmithCompareAnswer,
  type EmithCompareCaseId,
  type EmithCompareResult,
} from "@/lib/emith-compare-cases";
import type { EmithCompareOutcome } from "@/lib/emith-compare.functions";

/** The value of one Emith request in the metering plan: $0.001 of real cost. */
const REQUEST_USD = 0.001;

type CaseState =
  | { state: "running" }
  | { state: "done"; result: EmithCompareResult }
  | { state: "failed"; message: string };

const number = (n: number) => n.toLocaleString("en-US");
const dollars = (n: number) => `$${n.toFixed(5)}`;
const requests = (usd: number) => (usd / REQUEST_USD).toFixed(2);

function AnswerColumn({ answer }: { answer: EmithCompareAnswer }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border-2 border-black/10 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm" dir="auto">
          {answer.label}
        </b>
        {answer.ok && answer.finish === "length" && (
          <span className="rounded-full bg-[#fdecea] px-2 py-0.5 text-[11px] font-bold text-[#b42318]">
            انقطع قبل ما يخلص
          </span>
        )}
        {!answer.ok && (
          <span className="rounded-full bg-[#fdecea] px-2 py-0.5 text-[11px] font-bold text-[#b42318]">
            ما رد
          </span>
        )}
      </div>
      {answer.ok && !answer.skipped && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] tabular-nums text-[#55556a]">
          <div>
            <dt className="inline">داخل: </dt>
            <dd className="inline font-semibold text-[#121117]">{number(answer.input)}</dd>
            {answer.cached > 0 && <span> (مخزّن {number(answer.cached)})</span>}
          </div>
          <div>
            <dt className="inline">طالع: </dt>
            <dd className="inline font-semibold text-[#121117]">{number(answer.output)}</dd>
            <span> (تفكير {number(answer.reasoning)})</span>
          </div>
          <div>
            <dt className="inline">التكلفة: </dt>
            <dd className="inline font-semibold text-[#121117]" dir="ltr">
              {dollars(answer.costUsd)}
            </dd>
            <span> ≈ {requests(answer.costUsd)} طلب</span>
          </div>
          <div>
            <dt className="inline">الوقت: </dt>
            <dd className="inline font-semibold text-[#121117]">
              {(answer.ms / 1000).toFixed(1)} ث
            </dd>
          </div>
        </dl>
      )}
      {/* One block per line, each with its own direction, so a line like [[SHEET]] or a German
          sentence keeps its order inside an Arabic answer. */}
      <div className="max-h-96 overflow-auto break-words rounded-lg bg-[#f6f6f8] p-3 text-[13px] leading-6 text-[#121117]">
        {answer.text.split("\n").map((line, i) => (
          <div key={i} dir="auto" className="min-h-6 whitespace-pre-wrap">
            {line}
          </div>
        ))}
      </div>
    </div>
  );
}

function Totals({ done }: { done: EmithCompareResult[] }) {
  if (!done.length) return null;
  const slots = ["current", "saving"] as const;
  const totals = slots.map((slot) => {
    const answers = done.flatMap((r) =>
      r.answers.filter((a) => a.slot === slot && !a.skipped),
    );
    const ok = answers.filter((a) => a.ok);
    const cost = ok.reduce((sum, a) => sum + a.costUsd, 0);
    return {
      slot,
      label: answers[0]?.label ?? slot,
      cost,
      average: ok.length ? cost / ok.length : 0,
      tokens: ok.reduce((sum, a) => sum + a.input + a.output, 0),
      failed: answers.length - ok.length,
      cut: ok.filter((a) => a.finish === "length").length,
    };
  });
  // The share compares only the questions both columns were asked and answered, so a failure or a
  // question asked once does not make one side look cheaper.
  const both = done.filter(
    (r) => r.answers.length === 2 && r.answers.every((a) => a.ok && !a.skipped),
  );
  const pairCost = (slot: "current" | "saving") =>
    both.reduce((sum, r) => sum + (r.answers.find((a) => a.slot === slot)?.costUsd ?? 0), 0);
  const share =
    pairCost("current") > 0 ? Math.round((pairCost("saving") / pairCost("current")) * 100) : null;
  return (
    <section
      aria-label="المجموع"
      className="mt-6 rounded-2xl border-2 border-black/10 bg-white p-4"
    >
      <h2 className="text-[11px] font-black uppercase tracking-[0.16em] text-[#9a9aab]">
        المجموع لـ {done.length} من {EMITH_COMPARE_CASES.length} سؤال
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {totals.map((t) => (
          <div key={t.slot} className="rounded-xl bg-[#f6f6f8] p-3 text-sm">
            <b dir="auto">{t.label}</b>
            <p className="mt-1 tabular-nums">
              الكل <b dir="ltr">{dollars(t.cost)}</b> · المعدّل{" "}
              <b dir="ltr">{dollars(t.average)}</b> ≈ {requests(t.average)} طلب للجواب
            </p>
            <p className="mt-1 text-[12px] text-[#55556a] tabular-nums">
              {number(t.tokens)} توكن
              {t.failed > 0 && ` · ما رد ${t.failed}`}
              {t.cut > 0 && ` · انقطع ${t.cut}`}
            </p>
          </div>
        ))}
      </div>
      {share !== null && (
        <p className="mt-3 text-sm font-semibold">
          «بتفكير قليل» كلّف {share}% من الحالي، على {both.length} سؤال انسأل فيه الاثنين.
        </p>
      )}
    </section>
  );
}

/**
 * The same ready question, with exactly the instructions each Emith tool sends today, asked of
 * the model as Emith uses it and with little thinking where a tool does not set it yet; the two
 * answers side by side with their real tokens and cost. One question at a time, only the
 * questions that change (cheapest), or all of them one after the other.
 */
export function EmithModelCompare({
  run,
}: {
  run: (caseId: EmithCompareCaseId) => Promise<EmithCompareOutcome>;
}) {
  const [cases, setCases] = useState<Partial<Record<EmithCompareCaseId, CaseState>>>({});
  const [runningAll, setRunningAll] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const stop = useRef(false);

  async function runOne(caseId: EmithCompareCaseId) {
    setCases((now) => ({ ...now, [caseId]: { state: "running" } }));
    try {
      const outcome = await run(caseId);
      setCases((now) => ({
        ...now,
        [caseId]: outcome.ok
          ? { state: "done", result: outcome.result }
          : { state: "failed", message: outcome.message },
      }));
    } catch {
      setCases((now) => ({
        ...now,
        [caseId]: { state: "failed", message: "ما زبط الطلب. جرّب كمان مرة." },
      }));
    }
  }

  async function runAll(list: readonly { id: EmithCompareCaseId }[]) {
    stop.current = false;
    setRunningAll(true);
    setProgress({ done: 0, total: list.length });
    for (const c of list) {
      if (stop.current) break;
      await runOne(c.id);
      setProgress((p) => ({ ...p, done: p.done + 1 }));
    }
    setRunningAll(false);
  }

  const done = EMITH_COMPARE_CASES.flatMap((c) => {
    const s = cases[c.id];
    return s?.state === "done" ? [s.result] : [];
  });

  return (
    <div dir="rtl" className="mx-auto max-w-6xl px-4 py-8 text-[#121117] sm:px-5">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">مقارنة نماذج إيمث</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#55556a]">
        نفس السؤال، بنفس تعليمات كل أداة اليوم، بالإعدادات الحالية وبتفكير قليل. الأسئلة اللي
        أداتها ما بتتغيّر بتنسأل مرة وحدة بس. التكلفة من التوكنز اللي رجّعها المزوّد، وما بتنخصم أي
        طلبات ولا بيتغيّر إشي عند المتعلّمين.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() =>
            runningAll ? (stop.current = true) : void runAll(EMITH_COMPARE_CHANGED)
          }
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#121117] px-5 text-sm font-semibold text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a82f3]"
        >
          {runningAll ? <Loader2 size={16} className="animate-spin" /> : <PlayCircle size={16} />}
          {runningAll
            ? "وقّف بعد هالسؤال"
            : `جرّب الأسئلة اللي بتتغيّر (${EMITH_COMPARE_CHANGED.length})`}
        </button>
        {!runningAll && (
          <button
            type="button"
            onClick={() => void runAll(EMITH_COMPARE_CASES)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-black/10 bg-white px-5 text-sm font-semibold hover:bg-[#f0f0f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a82f3]"
          >
            <PlayCircle size={16} />
            {`جرّب كل الأسئلة (${EMITH_COMPARE_CASES.length})`}
          </button>
        )}
        {runningAll && (
          <span className="text-sm tabular-nums text-[#55556a]" aria-live="polite">
            خلص {progress.done} من {progress.total}
          </span>
        )}
      </div>

      <Totals done={done} />

      <ol className="mt-6 flex flex-col gap-4">
        {EMITH_COMPARE_CASES.map((c) => {
          const s = cases[c.id];
          return (
            <li
              key={c.id}
              data-case={c.id}
              className="rounded-2xl border-2 border-black/10 bg-[#fbfbfc] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <b>{c.tool}</b>
                  <span className="text-sm text-[#55556a]"> · {c.sample}</span>
                </div>
                <button
                  type="button"
                  disabled={s?.state === "running" || runningAll}
                  onClick={() => void runOne(c.id)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-black/10 bg-white px-4 text-sm font-semibold hover:bg-[#f0f0f3] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4a82f3]"
                >
                  {s?.state === "running" ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Play size={15} />
                  )}
                  {s?.state === "done" || s?.state === "failed" ? "جرّب مرة ثانية" : "جرّب"}
                </button>
              </div>
              {s?.state === "running" && (
                <p className="mt-3 text-sm text-[#55556a]" aria-live="polite">
                  بيسأل العمودين…
                </p>
              )}
              {s?.state === "failed" && (
                <p className="mt-3 text-sm font-semibold text-[#b42318]">{s.message}</p>
              )}
              {s?.state === "done" && (
                <>
                  <p className="mt-2 text-sm text-[#55556a]">
                    السؤال: <span dir="auto">{s.result.asked}</span>
                  </p>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {s.result.answers.map((a) => (
                      <AnswerColumn key={a.slot} answer={a} />
                    ))}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-[12px] text-[#9a9aab]">
        الأسعار من صفحات المزوّد الرسمية، مقروءة {done[0]?.pricesReadOn ?? "2026-12-19"}. الطلب
        هون محسوب على 0.001$.
      </p>
    </div>
  );
}
