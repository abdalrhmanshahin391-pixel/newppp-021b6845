import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { StartLearningLink } from "@/components/StartLearningLink";
import { UZYRA_MARK_PATHS, UZYRA_MARK_VIEWBOX } from "@/lib/brand";
import { markTourSeen } from "@/lib/uzywa-tour";
import "./uzywa-tour.css";

/**
 * The tour of Uzywa (Dec 2026, the owner's request): ten slides on a dark sky in a square window
 * over the page (the shade around it closes it), that turn with a swipe, the arrows, the keys or the bar of steps at the top. Each slide is either
 * Emith with a few lines, or a few lines with a small calm drawing of the feature behind them,
 * drawn here from the product's own pieces (its cube, its chat bubbles, its wheel's names). No
 * screenshots, so nothing goes stale when a page changes.
 */

type Lang = "ar" | "en";
type Slide = {
  id: string;
  /** Where the two lights in the sky sit for this slide (percent of the screen). */
  sky: [number, number, number, number];
  kicker: Record<Lang, string>;
  title: Record<Lang, string>;
  body: Record<Lang, string>;
  art: (lang: Lang) => ReactNode;
  extra?: (lang: Lang) => ReactNode;
};

const EMITH = (pose: string) => `/media/home/emith/emith-${pose}.webp`;

function CubeArt() {
  const levels = useRef({ input: 0, output: 0 });
  return (
    <div className="uzt-cube-art" aria-hidden="true">
      <span className="uzt-ring uzt-ring-1" />
      <span className="uzt-ring uzt-ring-2" />
      <span className="uzt-ring uzt-ring-3" />
      <span className="uzt-cube-box">
        <RitaCube levelsRef={levels} mode="idle" label="" />
      </span>
    </div>
  );
}

function EmithArt({ pose, lang }: { pose: string; lang: Lang }) {
  return (
    <div className="uzt-emith-art">
      <span className="uzt-emith-disc" aria-hidden="true" />
      <img
        src={EMITH(pose)}
        alt={lang === "ar" ? "إيمث" : "Emith"}
        width={568}
        height={694}
        className="uzt-emith"
        draggable={false}
      />
    </div>
  );
}

function VoiceArt({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  return (
    <div className="uzt-card uzt-voice" aria-hidden="true">
      <p className="uzt-bubble uzt-bubble-me" dir="ltr" style={{ ["--d" as string]: "0.15s" }}>
        Can I get some water, please?
        <span className="uzt-tick">✓</span>
      </p>
      <p
        className="uzt-bubble uzt-bubble-uz"
        dir={ar ? "rtl" : "ltr"}
        style={{ ["--d" as string]: "0.55s" }}
      >
        {ar ? "أكيد! وإذا بدك تحكيها أقصر: " : "Of course! Shorter: "}
        <bdi dir="ltr" className="uzt-nowrap">
          Water, please.
        </bdi>
      </p>
      <div className="uzt-voice-foot" style={{ ["--d" as string]: "0.9s" }}>
        <span className="uzt-mini-cube">
          <i />
          <i />
        </span>
        <span className="uzt-wave">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ ["--i" as string]: i }} />
          ))}
        </span>
      </div>
    </div>
  );
}

function WordArt({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  return (
    <div className="uzt-word" aria-hidden="true">
      <p className="uzt-sentence" dir={ar ? "rtl" : "ltr"}>
        {ar ? "بنقول " : "You say "}
        <span className="uzt-word-chip" dir="ltr">
          Ich möchte Wasser
        </span>
      </p>
      <div className="uzt-card uzt-word-pop" dir={ar ? "rtl" : "ltr"}>
        <p className="uzt-word-de" dir="ltr">
          Ich möchte Wasser
        </p>
        <p className="uzt-word-mean">{ar ? "بدي ماي" : "I'd like water"}</p>
        <p className="uzt-word-say">
          {ar ? "بتنلفظ: إِش مُوشته ڤاسَر" : "Say it: ish MERSH-tuh VAH-ser"}
        </p>
      </div>
    </div>
  );
}

const WHEEL = [
  { ar: "اشرحلي", en: "Explain", rgb: "110 168 255" },
  { ar: "معنى ونطق", en: "Meaning & sound", rgb: "62 224 200" },
  { ar: "فلاش كاردز", en: "Flashcards", rgb: "255 201 92" },
  { ar: "تمارين", en: "Practice", rgb: "183 155 255" },
];

function WheelChips({ lang }: { lang: Lang }) {
  return (
    <ul className="uzt-chips">
      {WHEEL.map((w, i) => (
        <li
          key={w.en}
          style={{ ["--rgb" as string]: w.rgb, ["--d" as string]: `${0.35 + i * 0.08}s` }}
        >
          <i aria-hidden="true" />
          {lang === "ar" ? w.ar : w.en}
        </li>
      ))}
    </ul>
  );
}

function RoadArt() {
  // Two lessons done, the one you're on, one still ahead, and the unit's end.
  const nodes = [
    { x: 60, y: 250, state: "done" },
    { x: 150, y: 175, state: "done" },
    { x: 95, y: 100, state: "now" },
    { x: 190, y: 40, state: "next" },
  ];
  return (
    <svg className="uzt-road" viewBox="0 0 250 300" aria-hidden="true">
      <path
        className="uzt-road-line"
        d="M60 250 C 110 240, 175 215, 150 175 S 70 130, 95 100 S 170 60, 190 40"
      />
      {nodes.map((n, i) => (
        <g
          key={i}
          className={`uzt-node uzt-node-${n.state}`}
          transform={`translate(${n.x} ${n.y})`}
          style={{ ["--d" as string]: `${0.2 + i * 0.15}s` }}
        >
          {n.state === "now" && <circle className="uzt-node-halo" r="25" />}
          <circle r="17" />
          {n.state === "done" && <path d="M-6.5 0.5 L-2 5 L7 -5" />}
          {n.state === "now" && <circle className="uzt-node-dot" r="5" />}
          {n.state === "next" && (
            <>
              <path d="M-3.4 -1.5 V-4 A3.4 3.4 0 0 1 3.4 -4 V-1.5" />
              <rect x="-5.2" y="-2" width="10.4" height="8" rx="2" />
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

function CardsArt({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  return (
    <div className="uzt-cards" aria-hidden="true">
      <div className="uzt-flash uzt-flash-3" />
      <div className="uzt-flash uzt-flash-2" />
      <div className="uzt-flash uzt-flash-1">
        <span className="uzt-flash-tag">{ar ? "بطاقة" : "Card"}</span>
        <span className="uzt-flash-word" dir="ltr">
          das Wasser
        </span>
        <span className="uzt-flash-rule" />
        <span className="uzt-flash-mean">{ar ? "الماي" : "water"}</span>
      </div>
    </div>
  );
}

const BOOKS = [
  { h: 168, level: "A2", tone: "#d9dde7" },
  { h: 196, level: "B1", tone: "#3c82f6" },
  { h: 150, level: "A2", tone: "#f3efe6" },
  { h: 184, level: "C1", tone: "#2a2a33" },
  { h: 160, level: "B2", tone: "#aec8f8" },
];

function ShelfArt() {
  return (
    <div className="uzt-shelf" aria-hidden="true">
      <div className="uzt-books">
        {BOOKS.map((b, i) => (
          <span
            key={i}
            className="uzt-book"
            style={{
              ["--h" as string]: `${b.h}px`,
              ["--tone" as string]: b.tone,
              ["--d" as string]: `${0.15 + i * 0.07}s`,
            }}
          >
            <b>{b.level}</b>
          </span>
        ))}
      </div>
      <span className="uzt-shelf-board" />
    </div>
  );
}

function TilesArt() {
  const tiles = ["W", "O", "R", "K", "D", "", "S", "A", "Y"];
  const found = new Set([0, 1, 2, 4]);
  return (
    <div className="uzt-tiles" dir="ltr" aria-hidden="true">
      {tiles.map((t, i) => (
        <span
          key={i}
          className={`uzt-tile ${found.has(i) ? "uzt-tile-found" : ""} ${t ? "" : "uzt-tile-mark"}`}
          style={{ ["--d" as string]: `${0.1 + i * 0.05}s` }}
        >
          {t || (
            <svg viewBox={UZYRA_MARK_VIEWBOX} aria-hidden="true">
              {UZYRA_MARK_PATHS.map((d) => (
                <path key={d.slice(0, 12)} d={d} />
              ))}
            </svg>
          )}
        </span>
      ))}
    </div>
  );
}

const SLIDES: Slide[] = [
  {
    id: "hello",
    sky: [30, 30, 70, 75],
    kicker: { ar: "جولة بيوزيوا", en: "A quick tour" },
    title: { ar: "إيمث، شريكتك في دراستك", en: "Emith, your study partner" },
    body: {
      ar: "بدقيقة وحدة بنفرجيك كيف بتتعلّم لغة وإنت بتحكيها.",
      en: "In one minute, see how you learn a language by speaking it.",
    },
    art: () => <CubeArt />,
  },
  {
    id: "talk",
    sky: [70, 25, 25, 80],
    kicker: { ar: "محادثة بالصوت", en: "Voice conversation" },
    title: { ar: "احكي، ويوزيوا بترد", en: "Talk, and Uzywa answers" },
    body: {
      ar: "احكي إنجليزي أو ألماني بصوت عالي، ويوزيوا بترد عليك بجملة أو جملتين، بالعربي الأردني أو بالإنجليزي.",
      en: "Speak English or German out loud and Uzywa answers in a sentence or two, in Jordanian Arabic or in English.",
    },
    art: (lang) => <VoiceArt lang={lang} />,
  },
  {
    id: "words",
    sky: [25, 70, 75, 30],
    kicker: { ar: "كلمة بكلمة", en: "Word by word" },
    title: { ar: "اضغط على أي كلمة", en: "Tap any word" },
    body: {
      ar: "أي كلمة أجنبية بردّها، اضغط عليها بتشوف معناها وكيف بتنلفظ.",
      en: "Tap any foreign word in her reply to see what it means and how to say it.",
    },
    art: (lang) => <WordArt lang={lang} />,
  },
  {
    id: "emith",
    sky: [50, 20, 50, 85],
    kicker: { ar: "إيمث", en: "Emith" },
    title: { ar: "اسأل إيمث عن أي جملة", en: "Ask Emith about any sentence" },
    body: {
      ar: "حدّد أي كلمة أو جملة واضغط على دائرة إيمث، بيفتحلك دولاب فيه:",
      en: "Select any word or sentence and tap Emith's circle. A wheel opens with:",
    },
    art: (lang) => <EmithArt pose="idea" lang={lang} />,
    extra: (lang) => <WheelChips lang={lang} />,
  },
  {
    id: "lessons",
    sky: [80, 60, 20, 35],
    kicker: { ar: "الدروس", en: "Lessons" },
    title: { ar: "طريقك، درس بعد درس", en: "Your road, one lesson at a time" },
    body: {
      ar: "الدروس مرتبة على طريق واحد بتبدأ فيه من المستوى اللي بتختاره، وكل درس بتخلّصه بيتعلّم عليه.",
      en: "Lessons sit on one road that starts at the level you choose, and every lesson you finish gets its tick.",
    },
    art: () => <RoadArt />,
  },
  {
    id: "board",
    sky: [35, 80, 65, 20],
    kicker: { ar: "اشرحلي", en: "Explain" },
    title: { ar: "شرح على اللوح", en: "A lesson on the board" },
    body: {
      ar: "اختار «اشرحلي» وبينفتحلك لوح بيشرحلك القاعدة خطوة خطوة، بالكتابة والصوت.",
      en: "Choose “Explain” and a board opens that walks you through the rule step by step, in writing and out loud.",
    },
    art: (lang) => <EmithArt pose="teach" lang={lang} />,
  },
  {
    id: "review",
    sky: [20, 35, 80, 70],
    kicker: { ar: "مراجعة", en: "Review" },
    title: { ar: "اللي بتتعلّمه ما بيضيع", en: "Keep what you learn" },
    body: {
      ar: "من الدولاب بتعمل فلاش كاردز وتمارين من أي جملة، وبتراجعها بعدين على راحتك.",
      en: "Turn any sentence into flashcards and practice from the wheel, then review them whenever you like.",
    },
    art: (lang) => <CardsArt lang={lang} />,
  },
  {
    id: "library",
    sky: [65, 75, 30, 25],
    kicker: { ar: "المكتبة", en: "Library" },
    title: { ar: "كتب على قد مستواك", en: "Books at your level" },
    body: {
      ar: "كتب وقصص، كل كتاب مكتوب عليه مستواه، وأي جملة فيه بتقدر تسأل عنها إيمث.",
      en: "Books and stories, each marked with its level, and Emith can help with any sentence in them.",
    },
    art: () => <ShelfArt />,
  },
  {
    id: "games",
    sky: [40, 25, 60, 80],
    kicker: { ar: "ألعاب", en: "Games" },
    title: { ar: "العب وتعلّم كلمات", en: "Play with words" },
    body: {
      ar: "ألعاب قصيرة بتعلّمك كلمات جديدة وإنت بتلعب، زي Wordcraft: لاقي الكلمات المخبّاية بين الأحرف.",
      en: "Short games that teach you new words while you play, like Wordcraft: find the words hidden in the letters.",
    },
    art: () => <TilesArt />,
  },
  {
    id: "go",
    sky: [50, 40, 50, 60],
    kicker: { ar: "جاهز؟", en: "Ready?" },
    title: { ar: "يلّا نبدأ", en: "Let's begin" },
    body: {
      ar: "ابدأ التعلّم، وإيمث ويوزيوا معك بكل خطوة.",
      en: "Start learning, with Emith and Uzywa at every step.",
    },
    art: (lang) => <EmithArt pose="cheer" lang={lang} />,
  },
];

export function UzywaTour({ onClose }: { onClose: () => void }) {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language?.startsWith("ar") ? "ar" : "en";
  const ar = lang === "ar";
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [way, setWay] = useState<"next" | "back">("next");
  const last = SLIDES.length - 1;
  const slide = SLIDES[index];

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    el.focus({ preventScroll: true });
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
      if (el.open) el.close();
    };
  }, []);

  useEffect(() => {
    // Seen to the end: the strip stays shut from the next page on (not now, so the focus can go
    // back to it when the tour closes).
    if (index === last) markTourSeen();
    // The Next button gives way to «Start learning» on the last slide: keep the keys working.
    const el = dialog.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [index, last]);

  const go = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(last, to));
      if (target === index) return;
      setWay(target > index ? "next" : "back");
      setIndex(target);
    },
    [index, last],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + (ar ? -1 : 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index + (ar ? 1 : -1));
    } else if (e.key === "Home") {
      go(0);
    } else if (e.key === "End") {
      go(last);
    }
  };

  // A swipe: the finger moving toward the reading direction's start brings the next slide.
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    const forward = ar ? dx > 0 : dx < 0;
    go(index + (forward ? 1 : -1));
  };

  // A press that starts and ends on the shade around the window closes it (not a swipe that
  // ends there).
  const downOnShade = useRef(false);

  const [a, b, c, d] = slide.sky;
  const count = (n: number) => String(n).padStart(2, "0");

  return createPortal(
    <dialog
      ref={dialog}
      className="uzt"
      tabIndex={-1}
      dir={ar ? "rtl" : "ltr"}
      lang={lang}
      aria-label={ar ? "جولة بيوزيوا" : "Uzywa tour"}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
      onPointerDownCapture={(e) => (downOnShade.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnShade.current) onClose();
      }}
    >
      <div
        className="uzt-sky"
        aria-hidden="true"
        style={{
          ["--ax" as string]: `${a}%`,
          ["--ay" as string]: `${b}%`,
          ["--bx" as string]: `${c}%`,
          ["--by" as string]: `${d}%`,
        }}
      >
        <span className="uzt-light uzt-light-a" />
        <span className="uzt-light uzt-light-b" />
        <span className="uzt-dots" />
      </div>

      <div className="uzt-frame">
        <div className="uzt-top">
          <ol className="uzt-steps" aria-label={ar ? "شرائح الجولة" : "Tour slides"}>
            {SLIDES.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-label={`${i + 1} / ${SLIDES.length}: ${s.title[lang]}`}
                  aria-current={i === index ? "step" : undefined}
                  data-state={i < index ? "done" : i === index ? "now" : "ahead"}
                  onClick={() => go(i)}
                >
                  <span />
                </button>
              </li>
            ))}
          </ol>
          <div className="uzt-head">
            <span className="uzt-head-side" />
            <UzyraWordmark size={14} className="uzt-mark" />
            <span className="uzt-head-side uzt-head-end">
              <button
                type="button"
                className="uzt-close"
                aria-label={ar ? "إغلاق الجولة" : "Close the tour"}
                onClick={onClose}
              >
                <X size={20} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          </div>
        </div>

        <div
          className="uzt-stage"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (start.current = null)}
        >
          <article
            key={slide.id}
            className={`uzt-slide uzt-slide-${slide.id}`}
            data-way={way}
            aria-roledescription={ar ? "شريحة" : "slide"}
            aria-label={`${index + 1} / ${SLIDES.length}`}
          >
            <div className="uzt-art">{slide.art(lang)}</div>
            <div className="uzt-copy">
              <p className="uzt-kicker">{slide.kicker[lang]}</p>
              <h2 className="uzt-title">{slide.title[lang]}</h2>
              <p className="uzt-body">{slide.body[lang]}</p>
              {slide.extra?.(lang)}
            </div>
          </article>
          <p className="uzt-sr" aria-live="polite">
            {`${index + 1} / ${SLIDES.length}: ${slide.title[lang]}`}
          </p>
        </div>

        <div className="uzt-bottom">
          <button
            type="button"
            className="uzt-round"
            aria-label={ar ? "السابق" : "Previous"}
            onClick={() => go(index - 1)}
            disabled={index === 0}
          >
            {ar ? (
              <ArrowRight size={20} aria-hidden="true" />
            ) : (
              <ArrowLeft size={20} aria-hidden="true" />
            )}
          </button>
          <p className="uzt-count" aria-hidden="true">
            <b>{count(index + 1)}</b>
            <span> / {count(SLIDES.length)}</span>
          </p>
          {index === last ? (
            <span className="uzt-end">
              <button type="button" className="uzt-again" onClick={() => go(0)}>
                {ar ? "من الأول" : "Again"}
              </button>
              <StartLearningLink className="uzt-primary" onOpen={onClose}>
                {ar ? "ابدأ التعلّم" : "Start learning"}
              </StartLearningLink>
            </span>
          ) : (
            <button type="button" className="uzt-primary" onClick={() => go(index + 1)}>
              {ar ? "التالي" : "Next"}
              {ar ? (
                <ArrowLeft size={18} aria-hidden="true" />
              ) : (
                <ArrowRight size={18} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
