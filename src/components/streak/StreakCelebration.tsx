import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { dayCount, shiftDay, type Celebration } from "@/lib/daily-streak";
import { StreakFlame } from "./StreakFlame";
import { setStreakMuted, soundReady, streakMuted, streakSounds } from "./streak-sound";
import "./streak-celebrate.css";

const WEEK_AR = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const WEEK_EN = ["S", "M", "T", "W", "T", "F", "S"];
const EMBERS = 14;

function milestone(n: number, arabic: boolean): string | null {
  const table: Record<number, [string, string]> = {
    3: ["3 أيام ورا بعض!", "Three in a row!"],
    7: ["أسبوع كامل!", "A whole week!"],
    14: ["أسبوعين كاملين!", "Two whole weeks!"],
    30: ["شهر كامل!", "A whole month!"],
    50: ["50 يوم!", "50 days!"],
    100: ["100 يوم!", "100 days!"],
    365: ["سنة كاملة!", "A whole year!"],
  };
  const hit = table[n];
  return hit ? hit[arabic ? 0 : 1] : null;
}

function words(c: Celebration, arabic: boolean) {
  const next = dayCount(c.current + 1, arabic);
  if (c.kind === "first") {
    return arabic
      ? {
          kicker: "السلسلة اليومية",
          title: "بلّشت سلسلتك اليومية!",
          body: "هاد أول يوم. ارجع بكرا وخلّيها يومين على التوالي.",
        }
      : {
          kicker: "Daily streak",
          title: "Your daily streak has started!",
          body: "This is day one. Come back tomorrow to make it 2 days in a row.",
        };
  }
  if (c.kind === "restart") {
    return arabic
      ? {
          kicker: "أهلين فيك من جديد",
          title: "رجعت! بلّشنا سلسلة جديدة",
          body: `سلسلتك اللي قبل كانت ${dayCount(c.lost, true)}. ارجع بكرا وخلّيها يومين، ويلا نكسر الرقم.`,
        }
      : {
          kicker: "Welcome back",
          title: "A new streak starts today!",
          body: `Your last streak was ${dayCount(c.lost, false)}. Come back tomorrow to make it 2, and let's beat it.`,
        };
  }
  return arabic
    ? {
        kicker: milestone(c.current, true) ?? "تتابعك زاد!",
        title: `صار تتابعك ${dayCount(c.current, true)} على التوالي!`,
        body: `كل يوم بترجع فيه بتكبر النار. ارجع بكرا وخلّيه ${next}.`,
      }
    : {
        kicker: milestone(c.current, false) ?? "Your streak grew!",
        title: `Your streak is now ${dayCount(c.current, false)} in a row!`,
        body: `Every day you come back, the flame grows. Come back tomorrow to make it ${next}.`,
      };
}

/**
 * The pop-up when a new day joins the streak (the owner's request, Dec 2026): a dark window over
 * the page, in the spirit of the tour's. The flame catches with a whoosh and a rising chime,
 * embers float up, the number rolls from yesterday's to today's, and the week's row lights up to
 * today. A new personal best gets its own badge and sparkle. The speaker button mutes the sounds
 * for good in this browser.
 */
export function StreakCelebration({
  arabic,
  celebration,
  days,
  today,
  onClose,
  onOpenCalendar,
}: {
  arabic: boolean;
  celebration: Celebration;
  days: string[];
  today: string;
  onClose: () => void;
  onOpenCalendar: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const [muted, setMuted] = useState(streakMuted);
  const [rolled, setRolled] = useState(false);
  const [closing, setClosing] = useState(false);
  const text = words(celebration, arabic);
  const reduce = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const week = useMemo(() => {
    const set = new Set(days);
    return Array.from({ length: 7 }, (_, i) => {
      const key = shiftDay(today, i - 6);
      const weekday = new Date(`${key}T00:00:00Z`).getUTCDay();
      return { key, weekday, active: set.has(key) || key === today, today: key === today };
    });
  }, [days, today]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const back = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    goRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    const roll = window.setTimeout(() => setRolled(true), reduce ? 0 : 650);
    return () => {
      window.clearTimeout(roll);
      root.style.overflow = before;
      if (el.open) el.close();
      back?.focus?.({ preventScroll: true });
    };
  }, [reduce]);

  // The sound: at once when the browser allows it, otherwise on the first touch of the page.
  const played = useRef(false);
  useEffect(() => {
    const play = () => {
      if (played.current || streakMuted()) return;
      played.current = true;
      streakSounds.celebrate(celebration.record);
    };
    if (soundReady()) {
      play();
      return;
    }
    const onFirstTouch = (e: Event) => {
      // Not on the way out: a press on close / continue just closes.
      if ((e.target as Element | null)?.closest?.("[data-quiet]")) return;
      play();
    };
    window.addEventListener("pointerdown", onFirstTouch, true);
    window.addEventListener("keydown", onFirstTouch, true);
    return () => {
      window.removeEventListener("pointerdown", onFirstTouch, true);
      window.removeEventListener("keydown", onFirstTouch, true);
    };
  }, [celebration.record]);

  const close = (then = onClose) => {
    if (closing) return;
    if (reduce) return then();
    setClosing(true);
    window.setTimeout(then, 240);
  };

  const downOnShade = useRef(false);
  const { previous, current } = celebration;

  return createPortal(
    <dialog
      ref={dialog}
      className="uz-streak-cel"
      data-closing={closing || undefined}
      data-record={celebration.record || undefined}
      dir={arabic ? "rtl" : "ltr"}
      lang={arabic ? "ar" : "en"}
      aria-labelledby="uzc-title"
      aria-describedby="uzc-body"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDownCapture={(e) => (downOnShade.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnShade.current) close();
      }}
    >
      <div className="uzc-card">
        <div className="uzc-top">
          <button
            type="button"
            className="uzc-icon"
            aria-pressed={muted}
            aria-label={
              muted ? (arabic ? "شغّل الصوت" : "Sound on") : arabic ? "اكتم الصوت" : "Mute"
            }
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setStreakMuted(next);
              if (!next && !played.current) {
                played.current = true;
                streakSounds.celebrate(celebration.record);
              }
            }}
          >
            {muted ? (
              <VolumeX size={18} aria-hidden="true" />
            ) : (
              <Volume2 size={18} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="uzc-icon"
            data-quiet
            aria-label={arabic ? "إغلاق" : "Close"}
            onClick={() => close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="uzc-stage" aria-hidden="true">
          <span className="uzc-glow" />
          <span className="uzc-ring" />
          <span className="uzc-ring uzc-ring-2" />
          <span className="uzc-embers">
            {Array.from({ length: EMBERS }, (_, i) => (
              <i
                key={i}
                style={{
                  ["--x" as string]: `${((i * 37) % 100) - 50}px`,
                  ["--d" as string]: `${(i * 0.23) % 2.4}s`,
                  ["--s" as string]: `${3 + (i % 4)}px`,
                }}
              />
            ))}
          </span>
          <span className="uzc-burst">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ ["--a" as string]: `${i * 30}deg` }} />
            ))}
          </span>
          <StreakFlame lit size={112} className="uzc-flame" />
        </div>

        <div className="uzc-count" dir="ltr" aria-hidden="true">
          <span className="uzc-roll" data-rolled={rolled || undefined}>
            <b>{previous}</b>
            <b>{current}</b>
          </span>
        </div>

        <p className="uzc-kicker">{text.kicker}</p>
        <h2 id="uzc-title" className="uzc-title">
          {text.title}
        </h2>
        <p id="uzc-body" className="uzc-body">
          {text.body}
        </p>

        {celebration.record && (
          <p className="uzc-record">
            <Trophy size={15} aria-hidden="true" />
            {arabic ? "رقم شخصي جديد!" : "New personal best!"}
          </p>
        )}

        <ol className="uzc-week" aria-label={arabic ? "آخر سبع أيام" : "The last seven days"}>
          {week.map((d, i) => (
            <li
              key={d.key}
              data-active={d.active || undefined}
              data-today={d.today || undefined}
              style={{ ["--i" as string]: i }}
            >
              <span className="uzc-week-dot">
                {d.active ? <StreakFlame lit size={14} /> : null}
              </span>
              <span className="uzc-week-name">
                {d.today ? (arabic ? "اليوم" : "Today") : (arabic ? WEEK_AR : WEEK_EN)[d.weekday]}
              </span>
            </li>
          ))}
        </ol>

        <div className="uzc-actions">
          <button ref={goRef} type="button" className="uzc-go" data-quiet onClick={() => close()}>
            {arabic ? "يلا نكمّل" : "Keep going"}
          </button>
          <button
            type="button"
            className="uzc-cal"
            data-quiet
            onClick={() => close(onOpenCalendar)}
          >
            <CalendarDays size={16} aria-hidden="true" />
            {arabic ? "شوف التقويم" : "See the calendar"}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
