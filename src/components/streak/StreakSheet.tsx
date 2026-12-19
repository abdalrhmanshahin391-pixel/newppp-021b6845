import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { monthGrid, dayCount } from "@/lib/daily-streak";
import type { StreakSummary } from "@/lib/daily-streak.functions";
import { StreakFlame } from "./StreakFlame";
import "./streak-sheet.css";

const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];
const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
// Sunday first, as in the owner's reference.
const WEEK_AR = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const WEEK_EN = ["S", "M", "T", "W", "T", "F", "S"];
const WEEK_FULL_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const WEEK_FULL_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** How far back the calendar goes: to the first counted day, and at most a year. */
const MAX_MONTHS_BACK = 12;

type Month = { y: number; m: number };
const monthIndex = (x: Month) => x.y * 12 + (x.m - 1);
const fromIndex = (i: number): Month => ({ y: Math.floor(i / 12), m: (i % 12) + 1 });
const monthOf = (key: string): Month => ({
  y: Number(key.slice(0, 4)),
  m: Number(key.slice(5, 7)),
});

/**
 * The streak sheet (السلسلة اليومية), as in the owner's reference: the title and line, today's
 * streak with its flame beside the personal best, and the month calendar with every learning day
 * in pink (days in a row join into one pill) and today ringed. A bottom sheet on phones that can
 * be pulled down to close; a window in the middle on larger screens.
 */
export function StreakSheet({
  arabic,
  summary,
  loading,
  error,
  onRetry,
  onClose,
}: {
  arabic: boolean;
  summary: StreakSummary | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  const today = summary?.today ?? new Date().toISOString().slice(0, 10);
  const days = useMemo(() => new Set(summary?.days ?? []), [summary]);
  const last = monthIndex(monthOf(today));
  const first = useMemo(() => {
    const earliest = summary?.days[0];
    const floor = last - MAX_MONTHS_BACK;
    return earliest ? Math.max(floor, monthIndex(monthOf(earliest))) : last;
  }, [summary, last]);
  const [shown, setShown] = useState(last);
  useEffect(() => setShown((s) => Math.min(Math.max(s, first), last)), [first, last]);
  const month = fromIndex(shown);
  const grid = useMemo(
    () => monthGrid(month.y, month.m, days, today),
    [month.y, month.m, days, today],
  );

  const close = () => {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    setClosing(true);
    window.setTimeout(onClose, 220);
  };

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const back = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
      if (el.open) el.close();
      back?.focus?.({ preventScroll: true });
    };
  }, []);

  // Pull the sheet down to close it (phones). Only from the handle and the top part, so the
  // calendar's own taps are not taken.
  const drag = useRef<{ y: number; id: number } | null>(null);
  const [pull, setPull] = useState(0);
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    drag.current = { y: e.clientY, id: e.pointerId };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    setPull(Math.max(0, e.clientY - drag.current.y));
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    if (pull > 90) close();
    setPull(0);
  };

  const downOnShade = useRef(false);
  const count = summary?.current ?? 0;
  const lit = !!summary && summary.activeToday && count > 0;
  const name = (arabic ? MONTHS_AR : MONTHS_EN)[month.m - 1];
  const tomorrow = count + (summary?.activeToday ? 1 : 0);

  return createPortal(
    <dialog
      ref={dialog}
      className="uz-streak-sheet"
      data-closing={closing || undefined}
      dir={arabic ? "rtl" : "ltr"}
      lang={arabic ? "ar" : "en"}
      aria-labelledby="uz-streak-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDownCapture={(e) => (downOnShade.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnShade.current) close();
      }}
    >
      <div
        className="uzs-panel"
        style={pull ? { transform: `translateY(${pull}px)`, transition: "none" } : undefined}
      >
        <div
          className="uzs-grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="uzs-handle" aria-hidden="true" />
          <button
            type="button"
            className="uzs-close"
            aria-label={arabic ? "إغلاق" : "Close"}
            onClick={close}
          >
            <X size={24} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <h2 id="uz-streak-title" className="uzs-title">
          {arabic ? "السلسلة اليومية" : "Daily streak"}
        </h2>
        <p className="uzs-lead">
          {arabic
            ? "هذا هو تتابعك، أو عدد الأيام المتتالية التي تدربت فيها."
            : "This is your streak: the number of days in a row you've practised."}
        </p>

        <div className="uzs-stats">
          <div className="uzs-now" data-lit={lit || undefined}>
            <StreakFlame lit={lit} size={46} className="uzs-now-flame" />
            <span className="uzs-now-num" dir="ltr">
              {summary ? count : loading ? "–" : "0"}
            </span>
          </div>
          <span className="uzs-divider" aria-hidden="true" />
          <div className="uzs-best">
            <p className="uzs-best-label">{arabic ? "أفضل رقم شخصي" : "Personal best"}</p>
            <p className="uzs-best-num" dir="ltr">
              {summary ? summary.best : loading ? "–" : "0"}
            </p>
          </div>
        </div>

        {error && !summary ? (
          <div className="uzs-error" role="alert">
            <p>
              {arabic ? "ما قدرنا نجيب تتابعك هلّق." : "We couldn't load your streak just now."}
            </p>
            <button type="button" onClick={onRetry}>
              {arabic ? "جرّب كمان مرة" : "Try again"}
            </button>
          </div>
        ) : (
          summary && (
            <p className="uzs-hint" data-lit={lit || undefined}>
              {summary.activeToday
                ? arabic
                  ? `يومك محسوب ✓ ارجع بكرا وخلّي تتابعك ${dayCount(tomorrow, true)}.`
                  : `Today counts ✓ Come back tomorrow to make it ${dayCount(tomorrow, false)}.`
                : count > 0
                  ? arabic
                    ? "تعلّم إشي اليوم عشان ما تنطفي النار."
                    : "Learn something today to keep the flame alive."
                  : arabic
                    ? "تعلّم إشي اليوم وبلّش سلسلتك."
                    : "Learn something today to start your streak."}
            </p>
          )
        )}

        <div className="uzs-month">
          <h3 className="uzs-month-name" aria-live="polite">
            {name} <span dir="ltr">{month.y}</span>
          </h3>
          <div className="uzs-nav">
            <button
              type="button"
              aria-label={arabic ? "الشهر السابق" : "Previous month"}
              disabled={shown <= first}
              onClick={() => setShown((s) => Math.max(first, s - 1))}
            >
              {arabic ? (
                <ChevronRight size={26} strokeWidth={1.7} aria-hidden="true" />
              ) : (
                <ChevronLeft size={26} strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              aria-label={arabic ? "الشهر التالي" : "Next month"}
              disabled={shown >= last}
              onClick={() => setShown((s) => Math.min(last, s + 1))}
            >
              {arabic ? (
                <ChevronLeft size={26} strokeWidth={1.7} aria-hidden="true" />
              ) : (
                <ChevronRight size={26} strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <table className="uzs-cal" key={shown}>
          <thead>
            <tr>
              {(arabic ? WEEK_AR : WEEK_EN).map((d, i) => (
                <th key={i} scope="col" abbr={(arabic ? WEEK_FULL_AR : WEEK_FULL_EN)[i]}>
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) =>
                  cell ? (
                    <td
                      key={c}
                      data-active={cell.active || undefined}
                      data-join-before={cell.joinBefore || undefined}
                      data-join-after={cell.joinAfter || undefined}
                      data-today={cell.today || undefined}
                      data-future={cell.future || undefined}
                      aria-current={cell.today ? "date" : undefined}
                      aria-label={
                        cell.active
                          ? `${cell.day} ${name}: ${arabic ? "تدرّبت" : "practised"}`
                          : undefined
                      }
                    >
                      <span className="uzs-day" dir="ltr">
                        {cell.day}
                      </span>
                    </td>
                  ) : (
                    <td key={c} aria-hidden="true" />
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>,
    document.body,
  );
}
