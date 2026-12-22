import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import type {
  EmithMeterPrices,
  EmithRecentCall,
  EmithToolUsage,
  EmithUsageView,
} from "@/lib/emith-usage-admin.functions";

/** Each tool as the admin knows it. */
export const EMITH_TOOL_NAMES: Record<string, string> = {
  page_translate: "ترجم الصفحة",
  page_explain: "فهّمني الصفحة",
  book_text: "مساعد الكتاب (تحديد)",
  book_cards: "بطاقات من كتاب",
  book_mcq: "أسئلة من كتاب",
  study_text: "شرح بالدرس",
  study_reply: "شرح جواب يوزيوا",
  study_ask: "سؤال بالدرس",
  cards: "بطاقات بالدرس",
  mcq: "أسئلة بالدرس",
  coach: "تصحيح الجملة",
  word_game: "لعبة الكلمات",
  whiteboard: "اللوح بالدرس",
  talk_board: "بطاقات وأسئلة من اللوح",
  call_board: "لوح بالمكالمة",
};

const RANGES = [
  { days: 1, label: "آخر 24 ساعة" },
  { days: 7, label: "آخر 7 أيام" },
  { days: 30, label: "آخر 30 يوم" },
];

const number = (n: number) => Math.round(n).toLocaleString("en-US");
const dollars = (n: number, digits = 4) => `$${n.toFixed(digits)}`;
const requests = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const toolName = (tool: string) => EMITH_TOOL_NAMES[tool] ?? tool;

function Totals({ tools, prices }: { tools: EmithToolUsage[]; prices: EmithMeterPrices }) {
  const sum = (key: keyof EmithToolUsage) => tools.reduce((s, t) => s + Number(t[key]), 0);
  const delivered = sum("delivered");
  const cost = sum("costUsd");
  const charged = sum("charged");
  const figures = [
    { label: "أجوبة وصلت", value: number(delivered) },
    { label: "التكلفة الحقيقية", value: dollars(cost) },
    { label: "انخصم من المتعلّمين", value: `${requests(charged)} طلب` },
    {
      label: "معدّل الجواب",
      value: delivered ? `${requests(cost / delivered / prices.requestUsd)} طلب` : "—",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {figures.map((f) => (
        <div key={f.label} className="rounded-xl border-2 border-black/10 bg-white p-3">
          <p className="text-[12px] text-[#55556a]">{f.label}</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#121117]" dir="ltr">
            {f.value}
          </p>
        </div>
      ))}
      {sum("unpaid") > 0 && (
        <p className="col-span-full text-[12px] text-[#b42318]">
          {requests(sum("unpaid"))} طلب ما انخصم لأنه ما ضل عند المتعلّم إشي (آخر جواب قبل ما يخلص
          رصيده).
        </p>
      )}
    </div>
  );
}

function ToolsTable({ tools, prices }: { tools: EmithToolUsage[]; prices: EmithMeterPrices }) {
  if (!tools.length) return <p className="text-sm text-[#55556a]">ما في أجوبة بهالفترة لسا.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border-2 border-black/10 bg-white">
      <table className="w-full min-w-[680px] text-right text-[13px] tabular-nums">
        <thead className="bg-[#f6f6f8] text-[12px] text-[#55556a]">
          <tr>
            <th className="p-2 font-semibold">الأداة</th>
            <th className="p-2 font-semibold">أجوبة</th>
            <th className="p-2 font-semibold">داخل</th>
            <th className="p-2 font-semibold">طالع (تفكير)</th>
            <th className="p-2 font-semibold">التكلفة</th>
            <th className="p-2 font-semibold">انخصم</th>
            <th className="p-2 font-semibold">معدّل الجواب</th>
          </tr>
        </thead>
        <tbody>
          {tools.map((t) => (
            <tr key={t.tool} className="border-t border-black/5">
              <td className="p-2 font-semibold text-[#121117]">{toolName(t.tool)}</td>
              <td className="p-2">
                {number(t.delivered)}
                {t.failed > 0 && <span className="text-[#55556a]"> (+{number(t.failed)} فشل)</span>}
              </td>
              <td className="p-2">{number(t.inputTokens)}</td>
              <td className="p-2">
                {number(t.outputTokens)}{" "}
                <span className="text-[#55556a]">({number(t.reasoningTokens)})</span>
              </td>
              <td className="p-2" dir="ltr">
                {dollars(t.costUsd)}
              </td>
              <td className="p-2">{requests(t.charged)}</td>
              <td className="p-2">
                {t.delivered ? requests(t.costUsd / t.delivered / prices.requestUsd) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const STATUS: Record<EmithRecentCall["status"], string> = {
  settled: "وصل",
  refunded: "فشل، ما انخصم",
  held: "مش مكتمل",
};

function Recent({ calls }: { calls: EmithRecentCall[] }) {
  if (!calls.length) return null;
  return (
    <ul className="flex flex-col divide-y divide-black/5 rounded-xl border-2 border-black/10 bg-white text-[13px]">
      {calls.map((c, i) => (
        <li key={i} className="flex flex-wrap items-center justify-between gap-2 p-2 tabular-nums">
          <span className="font-semibold text-[#121117]">
            {toolName(c.tool)}
            {c.admin && <span className="font-normal text-[#55556a]"> · إدارة</span>}
          </span>
          <span className="text-[#55556a]">{STATUS[c.status]}</span>
          <span className="text-[#55556a]">
            {c.inputTokens ?? "—"} داخل · {c.outputTokens ?? "—"} طالع
          </span>
          <span dir="ltr">{c.costUsd === null ? "—" : dollars(c.costUsd, 5)}</span>
          <span>{c.charged === null ? "—" : `${requests(c.charged)} طلب`}</span>
          <time className="text-[11px] text-[#55556a]" dateTime={c.at}>
            {new Date(c.at).toLocaleString("ar-JO", { dateStyle: "short", timeStyle: "short" })}
          </time>
        </li>
      ))}
    </ul>
  );
}

function PricesForm({
  prices,
  save,
}: {
  prices: EmithMeterPrices;
  save: (prices: EmithMeterPrices) => Promise<{ ok: true } | { ok: false; message: string }>;
}) {
  const [draft, setDraft] = useState(prices);
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  useEffect(() => setDraft(prices), [prices]);
  const field = (key: keyof EmithMeterPrices, label: string, step: string) => (
    <label className="flex flex-col gap-1 text-[12px] text-[#55556a]">
      {label}
      <input
        type={key === "pricesReadOn" ? "date" : "number"}
        step={step}
        min="0"
        dir="ltr"
        className="rounded-lg border-2 border-black/10 px-2 py-1 text-sm text-[#121117]"
        value={String(draft[key])}
        onChange={(e) =>
          setDraft({
            ...draft,
            [key]: key === "pricesReadOn" ? e.target.value : Number(e.target.value),
          })
        }
      />
    </label>
  );
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border-2 border-black/10 bg-white p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setState("saving");
        const out = await save(draft).catch(() => ({ ok: false as const, message: "ما انحفظ." }));
        setState(out.ok ? "saved" : out.message);
      }}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {field("inputPerM", "داخل ($ لكل مليون)", "0.01")}
        {field("cachedPerM", "داخل مخزّن ($ لكل مليون)", "0.01")}
        {field("outputPerM", "طالع ($ لكل مليون)", "0.01")}
        {field("requestUsd", "قيمة الطلب الواحد ($)", "0.0001")}
        {field("pricesReadOn", "تاريخ الأسعار", "1")}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={state === "saving"}
          className="inline-flex items-center gap-2 rounded-full bg-[#121117] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {state === "saving" ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          احفظ الأسعار
        </button>
        <p className="text-[12px] text-[#55556a]">
          {state === "saved"
            ? "انحفظت. الأجوبة الجاية بتنحسب فيها."
            : state !== "idle" && state !== "saving"
              ? state
              : "بتتطبّق على الأجوبة الجاية بس."}
        </p>
      </div>
    </form>
  );
}

/** Admins: what Emith's answers really used and cost, by tool, and the prices they count at. */
export function EmithUsage({
  read,
  save,
}: {
  read: (days: number) => Promise<EmithUsageView>;
  save: (prices: EmithMeterPrices) => Promise<{ ok: true } | { ok: false; message: string }>;
}) {
  const [days, setDays] = useState(7);
  const [view, setView] = useState<EmithUsageView | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    read(days)
      .catch((): EmithUsageView => ({ ok: false, message: "ما قدرنا نقرأ الاستهلاك هلأ." }))
      .then((next) => {
        if (!live) return;
        setView(next);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [days, read]);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8" dir="rtl">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-[#121117]">استهلاك إيمث الحقيقي</h1>
        <p className="text-sm leading-6 text-[#55556a]">
          كل جواب من إيمث بينخصم حسب التوكنز اللي استهلكها فعلًا. الجواب اللي بيفشل ما بينخصم.
          {view?.ok && ` الطلب الواحد = ${dollars(view.prices.requestUsd, 4)} من التكلفة الحقيقية.`}
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <button
            key={r.days}
            type="button"
            onClick={() => setDays(r.days)}
            aria-pressed={days === r.days}
            className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${
              days === r.days
                ? "border-[#121117] bg-[#121117] text-white"
                : "border-black/10 bg-white text-[#121117]"
            }`}
          >
            {r.label}
          </button>
        ))}
        {loading && <Loader2 size={18} className="mt-2 animate-spin text-[#55556a]" />}
      </div>
      {view && !view.ok && (
        <p className="rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">{view.message}</p>
      )}
      {view?.ok && (
        <>
          <Totals tools={view.tools} prices={view.prices} />
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold text-[#121117]">حسب الأداة</h2>
            <ToolsTable tools={view.tools} prices={view.prices} />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold text-[#121117]">آخر الأجوبة</h2>
            <Recent calls={view.recent} />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-bold text-[#121117]">الأسعار</h2>
            <PricesForm prices={view.prices} save={save} />
          </section>
        </>
      )}
    </main>
  );
}
