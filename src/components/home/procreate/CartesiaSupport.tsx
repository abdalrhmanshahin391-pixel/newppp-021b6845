import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useDotField } from "@/components/page-hero/useDotField";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";
import { useOnceInView, useReducedMotion } from "./ag-hooks";
import "./cartesia-support.css";

/**
 * Cartesia's own symbol, the file the owner sent, as it is: never redrawn, recoloured, turned,
 * cropped or given an effect. It stands alone on a plain white card; everything else keeps off it.
 */
const LOGO = "/home/cartesia/cartesia-symbol.png";

/**
 * «Thank you», in the site's languages. `fit` keeps the long and the square ones on one line.
 */
const THANKS = [
  { lang: "en", name: "English", word: "Thank you," },
  { lang: "de", name: "Deutsch", word: "Danke," },
  { lang: "fr", name: "Français", word: "Merci," },
  { lang: "es", name: "Español", word: "Gracias," },
  { lang: "hy", name: "Հայերեն", word: "Շնորհակալություն,", fit: 0.56 },
  { lang: "ja", name: "日本語", word: "ありがとう、", fit: 0.8 },
  { lang: "ko", name: "한국어", word: "감사합니다,", fit: 0.84 },
  { lang: "ar", name: "العربية", word: "شكراً،", fit: 0.86 },
] as const;

const WORDS = {
  ar: {
    all: "شكراً Cartesia على دعم يوزيوا.",
    to: "Cartesia",
    for: "على دعم يوزيوا.",
    pick: "قول شكراً بلغة ثانية",
    logo: "شعار Cartesia",
  },
  en: {
    all: "Thank you, Cartesia, for supporting Uzywa.",
    to: "Cartesia",
    for: "for supporting Uzywa.",
    pick: "Say thank you in another language",
    logo: "Cartesia’s logo",
  },
} as const;

/** Milliseconds: a letter typed, a letter taken back, and a word left standing. */
const TYPE = 62;
const ERASE = 30;
const STAY = 2400;
/** After a press on a language, its word stays longer. */
const STAY_PICKED = 7000;

/** White paper and Uzywa's blue, as at the top of the page. */
const PAINT: Record<Fill, string> = {
  ink: "#121117",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
/** Seconds Emith takes to draw herself in, and the least time between two of her pictures (ms). */
const DRAW_IN = 1.4;
const STEP = 30;

/** Emith with her flowers (emith-film/thanks.ts), fetched when the section is near. */
function EmithThanks() {
  const art = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);
  useEffect(() => {
    const svg = art.current;
    const group = lines.current;
    if (!svg || !group) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    const start = async () => {
      const { thanksFilm } = await import("@/components/rita/emith-film/thanks");
      if (gone) return;
      const film = thanksFilm(1.25);
      const paint = painter(group, PAINT);
      svg.dataset.film = "on";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        paint(film.scene(film.still));
        return;
      }
      let clock = 0;
      let last = 0;
      const tick = (now: number) => {
        request = requestAnimationFrame(tick);
        const step = last ? now - last : 0;
        if (last && step < STEP) return;
        last = now;
        clock += Math.min(step, 100) / 1000;
        // The pen's wobble, about nine times a second.
        const seed = Math.floor(clock * 8.7) % 6;
        paint(film.scene(Math.max(0, clock - DRAW_IN), seed, Math.min(1, clock / DRAW_IN)));
      };
      watch = new IntersectionObserver(
        (entries) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entries[entries.length - 1].isIntersecting) request = requestAnimationFrame(tick);
        },
        { threshold: 0.3 },
      );
      watch.observe(svg);
    };
    // If the drawing can't be fetched, the words and the logo say it by themselves.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        start().catch(() => undefined);
      },
      { rootMargin: "600px 0px" },
    );
    near.observe(svg);
    return () => {
      gone = true;
      near.disconnect();
      watch?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
    };
  }, []);
  return (
    <svg
      ref={art}
      className="uz-ct-emith"
      viewBox="-196 -412 310 420"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={lines} />
    </svg>
  );
}

/**
 * Right under the owner's film: thank you, Cartesia, for supporting Uzywa (the owner's words, Jan
 * 2027). Their logo on the left, alone on a white card, with the home hero's field of marks gathered
 * in a ring round it; on the right «Thank you, Cartesia», typed in and said again in each of the
 * site's languages, and Emith on top of the words with flowers, bowing. Pressing a language says it.
 *
 * It types only on screen and in a visible tab. Reduced motion: one word, one picture, no typing;
 * the languages still work.
 */
export function CartesiaSupport() {
  const ui = useUiLanguage();
  const words = WORDS[ui];
  const reduced = useReducedMotion();
  const first = ui === "ar" ? THANKS.length - 1 : 0;
  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLCanvasElement>(null);
  const middle = useRef<HTMLSpanElement>(null);
  const [now, setNow] = useState<number>(first);
  /** How many letters of the word stand; all of them until the typing starts. */
  const [letters, setLetters] = useState(Infinity);
  const [erasing, setErasing] = useState(false);
  const [picked, setPicked] = useState(false);
  const [live, setLive] = useState(false);
  const [shown, setShown] = useState(false);
  const grid = useOnceInView<HTMLDivElement>(0.8, () => setShown(true));
  useDotField(section, field, "#121117", middle);

  useEffect(() => {
    setNow(first);
    setLetters(Infinity);
    setErasing(false);
  }, [first]);

  useEffect(() => {
    const el = section.current;
    if (!el || reduced) {
      setLive(false);
      return;
    }
    let inView = false;
    const update = () => setLive(inView && !document.hidden);
    const seen = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { threshold: 0.3 },
    );
    seen.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      seen.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [reduced]);

  const said = THANKS[now];
  const all = [...said.word];
  useEffect(() => {
    if (!live) return;
    const full = letters >= all.length;
    const wait = erasing ? ERASE : full ? (picked ? STAY_PICKED : STAY) : TYPE;
    const timer = window.setTimeout(() => {
      if (erasing) {
        if (letters > 0) {
          setLetters(Math.min(letters, all.length) - 1);
          return;
        }
        setErasing(false);
        setNow((now + 1) % THANKS.length);
      } else if (full) {
        setPicked(false);
        setErasing(true);
      } else setLetters(letters + 1);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [live, letters, erasing, picked, now, all.length]);

  const say = (index: number) => {
    setNow(index);
    setErasing(false);
    setPicked(true);
    setLetters(reduced ? Infinity : 0);
  };

  const ar = ui === "ar";
  return (
    <section ref={section} className="uz-ct" lang={ui} aria-labelledby="uz-ct-title">
      <canvas ref={field} className="uz-ct-field" aria-hidden="true" />
      <div ref={grid} className="uz-ct-grid" data-shown={shown || undefined}>
        <div className="uz-ct-card">
          <span ref={middle} className="uz-ct-middle" aria-hidden="true" />
          <img
            className="uz-ct-logo"
            src={LOGO}
            alt={words.logo}
            width={600}
            height={600}
            decoding="async"
          />
        </div>
        <div className="uz-ct-words" dir={ar ? "rtl" : "ltr"}>
          <EmithThanks />
          <h2 id="uz-ct-title" className="uz-ct-title">
            <span className="uz-ct-sr">{words.all}</span>
            <span aria-hidden="true">
              <span
                className="uz-ct-thanks"
                lang={said.lang}
                data-live={live || undefined}
                style={{ "--fit": "fit" in said ? said.fit : 1 } as CSSProperties}
              >
                <bdi>{all.slice(0, letters).join("")}</bdi>
              </span>
              <span className="uz-ct-to">{words.to}</span>
              <span className="uz-ct-for">{words.for}</span>
            </span>
          </h2>
          <div className="uz-ct-langs" role="group" aria-label={words.pick}>
            {THANKS.map((one, i) => (
              <button
                key={one.lang}
                type="button"
                lang={one.lang}
                aria-pressed={i === now}
                onClick={() => say(i)}
              >
                {one.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
