import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  Clapperboard,
  GraduationCap,
  Headphones,
  Star,
  Type,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useShown } from "./ag-hooks";
import "./home-lessons.css";

type Lang = "ar" | "en";
type Text = Record<Lang, string>;

type Stop = {
  Icon: LucideIcon;
  kind: Text;
  title: string;
  meta: Text;
  state: "done" | "now" | "next";
  stars?: number;
};

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];

/** The first unit of the German A1 path, as the lessons page lays it out (words, grammar, reading, review). */
const STOPS: Stop[] = [
  {
    Icon: Type,
    kind: { en: "Words", ar: "كلمات" },
    title: "Begrüßung und Abschied",
    meta: { en: "14 words", ar: "14 كلمة" },
    state: "done",
    stars: 3,
  },
  {
    Icon: Headphones,
    kind: { en: "PDF + audio", ar: "PDF + صوت" },
    title: "Sich vorstellen: du und Sie",
    meta: { en: "Grammar · 3 goals", ar: "قواعد · 3 أهداف" },
    state: "now",
  },
  {
    Icon: Clapperboard,
    kind: { en: "Clips and questions", ar: "مقاطع وأسئلة" },
    title: "Erster Tag im Deutschkurs",
    meta: { en: "Reading · 2 goals", ar: "قراءة · 2 أهداف" },
    state: "next",
  },
  {
    Icon: BookOpenText,
    kind: { en: "Review", ar: "مراجعة" },
    title: "Wiederholung: Einheit 1",
    meta: { en: "2 goals", ar: "2 أهداف" },
    state: "next",
  },
];

const STEPS: Text[] = [
  { en: "Pick your level, from A1 to C1", ar: "اختار مستواك، من A1 لـ C1" },
  {
    en: "Uzywa opens each lesson and teaches it out loud",
    ar: "يوزيوا بتفتح كل درس وبتشرحه بصوتها",
  },
  {
    en: "Questions and film clips between lessons, with stars",
    ar: "أسئلة ومقاطع أفلام بين الدروس، مع نجوم",
  },
];

/**
 * Lessons on the home page, drawn for the home page (owner's wish, Dec 2026: «design it
 * yourself»): the copy beside a path card in Uzywa's blue, with the level steps on top, the first
 * unit's stops (words, grammar with audio, reading with clips, review) and the stop you are on.
 * The stops rise in one after another the first time the card is in view.
 */
export function HomeLessons() {
  const lang = useUiLanguage();
  const ar = lang === "ar";
  const { ref, shown } = useShown<HTMLDivElement>(0.9);
  return (
    <section className="uz-ls" dir={ar ? "rtl" : "ltr"} lang={lang} aria-labelledby="uz-ls-title">
      <div className="uz-ls-wrap">
        <div className="uz-ls-copy">
          <p className="uz-ls-kicker">
            <GraduationCap size={16} strokeWidth={2.2} aria-hidden="true" />
            {ar ? "الدروس" : "Lessons"}
          </p>
          <h2 id="uz-ls-title" className="uz-ls-title">
            {ar ? "دروس قصيرة، ولكل درس هدف واضح." : "Short lessons, one clear goal each."}
          </h2>
          <p className="uz-ls-text">
            {ar
              ? "مسار مرتّب وحدة بوحدة: كلمات، قواعد بالصوت، قراءة وأسئلة. بتكسب نجوم كل ما توصل لهدف، وبتكمّل من وين ما وقفت."
              : "A path laid out unit by unit: words, grammar with audio, reading and questions. Earn stars as you reach each goal, and pick up where you stopped."}
          </p>
          <ol className="uz-ls-steps">
            {STEPS.map((step, i) => (
              <li key={i}>
                <span className="uz-ls-num" aria-hidden="true">
                  {i + 1}
                </span>
                {step[lang]}
              </li>
            ))}
          </ol>
          <Link to="/rita-lessons" className="uz-ls-cta">
            {ar ? "افتح الدروس" : "Open the lessons"}
            <ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>

        <div ref={ref} className="uz-ls-media" data-shown={shown || undefined}>
          <div
            className="uz-ls-card"
            role="img"
            aria-label={
              ar ? "مسار الدروس: الوحدة الأولى بمستوى A1" : "The lesson path: unit 1 at level A1"
            }
          >
            <div className="uz-ls-levels" aria-hidden="true">
              {LEVELS.map((level, i) => (
                <span key={level} data-on={i === 0 || undefined}>
                  {level}
                </span>
              ))}
            </div>
            <div className="uz-ls-unit" aria-hidden="true">
              <span className="uz-ls-unit-n">1</span>
              <span className="uz-ls-unit-text">
                <small>{ar ? "الوحدة الأولى · 4 محطات" : "Unit 1 · 4 stops"}</small>
                <b>{ar ? "التعارف والتحية" : "Introductions and greetings"}</b>
              </span>
              <img
                src="/art/lesson-path/pop-up-city.svg"
                alt=""
                width={360}
                height={236}
                loading="lazy"
              />
            </div>
            <ol className="uz-ls-path" aria-hidden="true">
              {STOPS.map((stop, n) => (
                <li key={stop.title} data-state={stop.state} style={{ "--n": n } as CSSProperties}>
                  <span className="uz-ls-icon">
                    {stop.state === "done" ? (
                      <Check size={20} strokeWidth={2.6} />
                    ) : (
                      <stop.Icon size={20} strokeWidth={2.2} />
                    )}
                  </span>
                  <span className="uz-ls-stop">
                    <small>{stop.kind[lang]}</small>
                    <b dir="ltr" lang="de">
                      {stop.title}
                    </b>
                    <span>{stop.meta[lang]}</span>
                  </span>
                  {stop.state === "done" ? (
                    <span className="uz-ls-stars">
                      {[0, 1, 2].map((s) => (
                        <Star key={s} size={14} data-on={s < (stop.stars ?? 0) || undefined} />
                      ))}
                    </span>
                  ) : stop.state === "now" ? (
                    <span className="uz-ls-here">{ar ? "إنت هون" : "You're here"}</span>
                  ) : null}
                </li>
              ))}
            </ol>
            <div className="uz-ls-continue" aria-hidden="true">
              <span>{ar ? "كمّل" : "Continue"}</span>
              <b dir="ltr" lang="de">
                Sich vorstellen: du und Sie
              </b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
