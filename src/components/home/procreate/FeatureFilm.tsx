import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { Layers, ListChecks, ListTree, PenLine, Volume2, type LucideIcon } from "lucide-react";
import { UzyraMark } from "@/components/brand/UzyraMark";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { SplashField } from "@/components/language/SplashField";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import {
  CHAPTERS,
  CUES,
  LOOP,
  SPOTS,
  STAGE,
  cardAt,
  chapterAt,
  cueFloor,
  layoutFor,
  loopTime,
  pointerAt,
  reached,
  stageScale,
  untilNextCue,
  type Layout,
} from "./feature-film";
import "./feature-film.css";

type Lang = "ar" | "en";

const COPY = {
  kicker: { ar: "شوف كيف بتشتغل", en: "See it at work" },
  title: {
    ar: "إنت احكي، ويوزيوا بتحوّل كلامك لدرس.",
    en: "You talk. Uzywa turns it into a lesson.",
  },
  lead: {
    ar: "بالمحادثة الحرة بتحكي بصوتك عن أي موضوع. اطلب كلمات أو قاعدة فبتنكتب على اللوح، ومن أي جزء منها بتعمل فلاش كاردز وتمارين.",
    en: "In free talk you speak out loud about anything. Ask for words or a rule and they are written on the board, and any part of it becomes flashcards and exercises.",
  },
  cta: { ar: "جرّب المحادثة الحرة", en: "Try free talk" },
  summary: {
    ar: "عرض متحرك: متعلّم بيطلب من يوزيوا بصوته كلمات عن الفلسفة، فبتكتبها جدول على اللوح. بعدين بيحدّد الجدول، وإيمث بتعمل منه فلاش كاردز، وبعدها تمارين اختيار من متعدد.",
    en: "An animation: a learner asks Uzywa out loud for words about philosophy, and she writes them as a table on the board. The learner selects the table, Emith turns it into flashcards, then into multiple-choice exercises.",
  },
} as const;

const CHAPTER_COPY: Record<
  (typeof CHAPTERS)[number]["id"],
  { name: Record<Lang, string>; line: Record<Lang, string> }
> = {
  talk: {
    name: { ar: "المحادثة الحرة", en: "Free talk" },
    line: {
      ar: "احكي بصوتك عن أي موضوع، واطلب القواعد والكلمات، ويوزيوا بتكتبهم على اللوح.",
      en: "Talk about anything out loud. Ask for rules or words, and Uzywa writes them on the board.",
    },
  },
  cards: {
    name: { ar: "فلاش كاردز", en: "Flashcards" },
    line: {
      ar: "حدّد أي كلمات من اللوح، وإيمث بتعملك منها فلاش كاردز بمعناها.",
      en: "Select any words on the board, and Emith turns them into flashcards with their meaning.",
    },
  },
  practice: {
    name: { ar: "تمارين", en: "Exercises" },
    line: {
      ar: "ومن نفس الكلمات، تمارين قصيرة بتثبّتها في راسك.",
      en: "From the same words, short exercises make them stick.",
    },
  },
};

const TERMS = [
  { de: "Existenz", ar: "وجود", en: "existence" },
  { de: "Erkenntnis", ar: "معرفة", en: "knowledge" },
  { de: "Ethik", ar: "أخلاق", en: "ethics" },
  { de: "Wahrheit", ar: "حقيقة", en: "truth" },
  { de: "Freiheit", ar: "حرية", en: "freedom" },
  { de: "Sinn", ar: "معنى", en: "meaning" },
];

/** The three cards the film turns: Existenz, Erkenntnis, Wahrheit. */
const CARDS = [TERMS[0], TERMS[1], TERMS[3]];

const LINES = {
  greet: {
    ar: "أهلاً وسهلاً! أنا يوزيوا، معلّمتك للألماني. عن شو بدك نحكي اليوم؟",
    en: "Hi! I'm Uzywa, your German tutor. What would you like to talk about today?",
  },
  me: {
    ar: "بدي كلمات أحكي فيها عن الفلسفة، اكتبهم على اليمين لو سمحت.",
    en: "Can you give me some words to talk about philosophy, on the right please?",
  },
  reply: { ar: "هيني كتبتلك الكلمات على اليمين.", en: "I wrote the words on the right." },
  listening: { ar: "بسمعك…", en: "Listening…" },
  thinking: { ar: "بتفكّر…", en: "Thinking…" },
  type: { ar: "اكتب ليوزيوا…", en: "Write to Uzywa…" },
  parts: { ar: "جزء واحد", en: "1 part" },
  onBoard: { ar: "على اللوح ←", en: "On the board →" },
  board: { ar: "اللوح", en: "Board" },
  writing: { ar: "عم تكتب…", en: "Writing…" },
  emptyTitle: { ar: "هون بتنكتب القواعد والكلمات", en: "Rules and words are written here" },
  emptyLine: {
    ar: "اطلب من يوزيوا تشرحلك قاعدة أو تعطيك كلمات عن أي موضوع.",
    en: "Ask Uzywa to explain a rule or give you words on any topic.",
  },
  sub: {
    ar: "كلمات بتستعملها لما تحكي عن الفلسفة.",
    en: "Common words used when discussing philosophy.",
  },
  watch: {
    ar: "انتبه: «Erkenntnis» اسم، مش فعل.",
    en: "Watch out: “Erkenntnis” is a noun, not a verb.",
  },
  cards: { ar: "فلاش كاردز", en: "Flashcards" },
  from: { ar: "من اللوح · ٦ كلمات", en: "From the board · 6 words" },
  tap: { ar: "اضغط لتشوف المعنى", en: "Tap to see the meaning" },
  meaning: { ar: "المعنى", en: "Meaning" },
  word: { ar: "كلمة", en: "Word" },
  practice: { ar: "تمارين", en: "Practice" },
  making: { ar: "بنجهّز التمارين…", en: "Preparing your exercises…" },
  right: { ar: "صح!", en: "Correct!" },
  prev: { ar: "السابق", en: "Back" },
  next: { ar: "التالي", en: "Next" },
  end: { ar: "كل هاد من محادثة وحدة.", en: "All of it from one conversation." },
} as const;

const QUESTIONS = [
  {
    q: {
      ar: "شو المقابل الألماني لكلمة «معرفة»؟",
      en: "What is the German word for “knowledge”?",
    },
    options: {
      ar: ["Erkenntnis", "Sinn", "Ethik", "Existenz"],
      en: ["Erkenntnis", "Sinn", "Ethik", "Existenz"],
    },
    right: 0,
  },
  {
    q: { ar: "شو معنى «Freiheit»؟", en: "What does “Freiheit” mean?" },
    options: {
      ar: ["حقيقة", "معنى", "حرية", "وجود"],
      en: ["truth", "meaning", "freedom", "existence"],
    },
    right: 2,
  },
];

/** Emith's wheel in free talk: four slices, clockwise from the top, in their own colours. */
const WHEEL: { id: string; ar: string; en: string; rgb: string; Icon: LucideIcon }[] = [
  { id: "meaning", ar: "معنى ونطق", en: "Meaning & sound", rgb: "62 224 200", Icon: Volume2 },
  { id: "cards", ar: "فلاش كاردز", en: "Flashcards", rgb: "255 201 92", Icon: Layers },
  { id: "practice", ar: "تمارين", en: "Practice", rgb: "183 155 255", Icon: ListChecks },
  { id: "parts", ar: "فكّك الجملة", en: "Break it down", rgb: "95 214 255", Icon: ListTree },
];

const EMITH = "/media/home/emith/emith-avatar.webp";

/**
 * The film's clock. It runs only while the section is on screen in a visible tab, re-draws only at
 * a cue, and starts the turn again at the end. `turn` counts the turns, so CSS animations restart.
 */
function useFilmClock(playing: boolean) {
  const [t, setT] = useState(0);
  const [turn, setTurn] = useState(0);
  const clock = useRef({ base: 0, since: 0 });

  useEffect(() => {
    if (!playing) return;
    const c = clock.current;
    c.since = performance.now();
    let timer = 0;
    const now = () => c.base + (performance.now() - c.since) / 1000;
    const tick = () => {
      const elapsed = now();
      setT(cueFloor(loopTime(elapsed)));
      setTurn(Math.floor(elapsed / LOOP));
      timer = window.setTimeout(tick, untilNextCue(loopTime(elapsed)) * 1000 + 16);
    };
    tick();
    return () => {
      window.clearTimeout(timer);
      c.base = now();
    };
  }, [playing]);

  return { t, turn };
}

export function FeatureFilm() {
  const lang = useUiLanguage();
  const ar = lang === "ar";
  const section = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);
  const [fit, setFit] = useState<{ layout: Layout; k: number }>({ layout: "wide", k: 0.6 });

  useEffect(() => {
    const el = section.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const w = el.parentElement?.clientWidth ?? el.clientWidth;
      const layout = layoutFor(w);
      setFit({ layout, k: stageScale(layout, w) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, []);

  const playing = inView && visible;
  const { t, turn } = useFilmClock(playing);
  const chapter = chapterAt(t);
  const { layout, k } = fit;
  const size = STAGE[layout];

  return (
    <section
      ref={section}
      className="uz-ff"
      dir={ar ? "rtl" : "ltr"}
      lang={lang}
      aria-labelledby="uz-ff-title"
    >
      <div className="uz-ff-card" data-playing={playing || undefined}>
        <div className="uz-ff-sky" aria-hidden="true">
          {playing ? (
            <SplashField
              key={`${turn}-${chapter}`}
              origin={stageRef}
              quiet={copyRef}
              tone="white"
            />
          ) : null}
        </div>

        <div ref={copyRef} className="uz-ff-copy">
          <p className="uz-ff-kicker">
            <i aria-hidden="true" />
            {COPY.kicker[lang]}
          </p>
          <h2 id="uz-ff-title" className="uz-ff-title">
            {COPY.title[lang]}
          </h2>
          <p className="uz-ff-lead">{COPY.lead[lang]}</p>
        </div>

        <div className="uz-ff-room">
          <div
            ref={viewport}
            className="uz-ff-viewport"
            data-layout={layout}
            style={{ width: size.w * k, height: size.h * k }}
          >
            <p className="uz-ff-sr">{COPY.summary[lang]}</p>
            <div
              ref={stageRef}
              className="uz-ff-stage"
              aria-hidden="true"
              data-layout={layout}
              data-out={reached(t, "out") || undefined}
              data-open={reached(t, "open") || undefined}
              style={{ width: size.w, height: size.h, transform: `scale(${k})` }}
            >
              <Stage key={turn} t={t} lang={lang} layout={layout} />
            </div>
          </div>
        </div>

        <div className="uz-ff-foot">
          <ol className="uz-ff-chapters" aria-hidden="true">
            {CHAPTERS.map((c, i) => (
              <li
                key={c.id}
                data-state={i < chapter ? "done" : i === chapter ? "now" : "ahead"}
                style={{ ["--len" as string]: `${c.to - c.from}s` } as CSSProperties}
              >
                <span className="uz-ff-bar">
                  <span key={`${turn}-${i === chapter}`} />
                </span>
                <span className="uz-ff-chapter-name">
                  <b>{String(i + 1).padStart(2, "0")}</b>
                  {CHAPTER_COPY[c.id].name[lang]}
                </span>
              </li>
            ))}
          </ol>
          <p key={`${turn}-${chapter}`} className="uz-ff-line" aria-hidden="true">
            {CHAPTER_COPY[CHAPTERS[chapter].id].line[lang]}
          </p>
          <ul className="uz-ff-sr">
            {CHAPTERS.map((c) => (
              <li key={c.id}>
                {CHAPTER_COPY[c.id].name[lang]}: {CHAPTER_COPY[c.id].line[lang]}
              </li>
            ))}
          </ul>
          <Link to="/rita-conversations" className="uz-ff-cta">
            {COPY.cta[lang]}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Everything inside the drawn app window, at one moment `t` of the film. */
function Stage({ t, lang, layout }: { t: number; lang: Lang; layout: Layout }) {
  const ar = lang === "ar";
  const at = (cue: keyof typeof CUES) => reached(t, cue);
  const writing = at("writing") && !at("written");
  const written = at("written");
  const selected = at("select") && !at("end");
  const wheelOpen = (at("wheel") && !at("cards")) || (at("back") && !at("practice"));
  const pressed =
    at("pickCards") && !at("cards")
      ? "cards"
      : at("pickPractice") && !at("practice")
        ? "practice"
        : null;
  const cardsOpen = at("cards") && !at("back");
  const practiceOpen = at("practice") && !at("end");
  const q = at("q2") ? 1 : 0;
  const picked = (q === 0 && at("pick1")) || (q === 1 && at("pick2"));
  const card = cardAt(t);
  const spot = pointerAt(t);
  const tap = at("pick2")
    ? "pick2"
    : at("pick1")
      ? "pick1"
      : at("pickPractice")
        ? "pickPractice"
        : at("pickCards")
          ? "pickCards"
          : null;
  const voice = at("heard") && !at("reply") ? LINES.thinking[lang] : LINES.listening[lang];
  const words = LINES.me[lang].split(" ");
  const meaningOf = (term: (typeof TERMS)[number]) => (ar ? term.ar : term.en);

  return (
    <div className="ff-app">
      <div className="ff-bar">
        <UzyraWordmark size={layout === "wide" ? 13 : 12} />
        <span className="ff-bar-dots">
          <i />
          <i />
          <i />
        </span>
      </div>

      {/* The conversation */}
      <div className="ff-chat" dir={ar ? "rtl" : "ltr"}>
        <div className="ff-her" data-in={at("greet") || undefined}>
          <span className="ff-her-mark">
            <UzyraMark />
          </span>
          <p>{LINES.greet[lang]}</p>
        </div>

        <div className="ff-me-row">
          <p className="ff-me" data-in={at("speak") || undefined} dir={ar ? "rtl" : "ltr"}>
            {words.map((w, i) => (
              <span key={i} style={{ ["--i" as string]: i } as CSSProperties}>
                {w}{" "}
              </span>
            ))}
            <span className="ff-me-ok" data-in={at("heard") || undefined}>
              ✓
            </span>
          </p>
        </div>

        <div className="ff-her" data-in={at("reply") || undefined}>
          <span className="ff-her-mark">
            <UzyraMark />
          </span>
          <div>
            <p>{LINES.reply[lang]}</p>
            <div className="ff-doc">
              <span className="ff-doc-page">
                <i />
                <i />
                <i />
              </span>
              <span className="ff-doc-text">
                <b dir="ltr">PHILOSOPHY TERMS</b>
                <small>{LINES.parts[lang]}</small>
              </span>
              <span className="ff-doc-go">{LINES.onBoard[lang]}</span>
            </div>
          </div>
        </div>

        <div className="ff-voice">
          <div className="ff-voice-wave" data-live={(at("listen") && !at("end")) || undefined}>
            <span className="ff-voice-label">{voice}</span>
            <span className="ff-voice-bars">
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} style={{ ["--i" as string]: i } as CSSProperties} />
              ))}
            </span>
          </div>
          <div className="ff-voice-field">{LINES.type[lang]}</div>
        </div>
      </div>

      {/* The board */}
      <div className="ff-board" data-up={at("writing") || undefined}>
        <div className="ff-tabs" dir={ar ? "rtl" : "ltr"}>
          <span className="ff-tab-pen">
            <PenLine size={14} strokeWidth={2.2} />
          </span>
          <span className="ff-tab-name">{LINES.board[lang]}</span>
          {writing ? (
            <span className="ff-tab ff-tab-writing">
              <i />
              {LINES.writing[lang]}
            </span>
          ) : null}
          {written ? (
            <span className="ff-tab ff-tab-on" dir="ltr">
              Philosophy terms
            </span>
          ) : null}
        </div>

        <div className="ff-paper" data-state={written ? "written" : writing ? "writing" : "empty"}>
          <div className="ff-empty" dir={ar ? "rtl" : "ltr"}>
            <span className="ff-empty-pen">
              <PenLine size={20} strokeWidth={2} />
            </span>
            <b>{LINES.emptyTitle[lang]}</b>
            <p>{LINES.emptyLine[lang]}</p>
          </div>

          <div className="ff-lines">
            <i />
            <i />
            <i />
            <i />
          </div>

          <div className="ff-guide">
            <div className="ff-guide-head">
              <b dir="ltr">PHILOSOPHY TERMS</b>
              <UzyraWordmark size={9} />
            </div>
            <p className="ff-guide-sub" dir={ar ? "rtl" : "ltr"}>
              {LINES.sub[lang]}
            </p>
            <div className="ff-table" dir="ltr">
              <div className="ff-th">
                <span>{ar ? "ARABIC" : "ENGLISH"}</span>
                <span>GERMAN</span>
              </div>
              {TERMS.map((term, i) => (
                <div
                  key={term.de}
                  className="ff-tr"
                  data-sel={selected || undefined}
                  style={{ ["--i" as string]: i } as CSSProperties}
                >
                  <span dir={ar ? "rtl" : "ltr"}>
                    <em>{meaningOf(term)}</em>
                  </span>
                  <span>
                    <em>
                      <b>{term.de}</b>
                    </em>
                  </span>
                </div>
              ))}
            </div>
            <p className="ff-watch" dir={ar ? "rtl" : "ltr"}>
              {LINES.watch[lang]}
            </p>
          </div>
        </div>
      </div>

      {/* Emith and her wheel */}
      <div
        className="ff-emith"
        data-in={(at("emith") && !at("end")) || undefined}
        data-open={wheelOpen || undefined}
      >
        {WHEEL.map((w, i) => (
          <span
            key={w.id}
            className={`ff-chip ff-chip-${i}`}
            data-pressed={pressed === w.id || undefined}
            dir={ar ? "rtl" : "ltr"}
            style={{ ["--rgb" as string]: w.rgb, ["--i" as string]: i } as CSSProperties}
          >
            <w.Icon size={14} strokeWidth={2.2} />
            {ar ? w.ar : w.en}
          </span>
        ))}
        <span className="ff-emith-face">
          <img src={EMITH} alt="" width={64} height={64} decoding="async" loading="lazy" />
        </span>
      </div>

      {/* The flashcards window */}
      <div
        className="ff-win ff-win-cards"
        data-in={cardsOpen || undefined}
        dir={ar ? "rtl" : "ltr"}
      >
        <div className="ff-win-head">
          <Layers size={15} strokeWidth={2.2} />
          {LINES.cards[lang]}
          <span className="ff-win-x">×</span>
        </div>
        <p className="ff-win-from">{LINES.from[lang]}</p>
        <div className="ff-count">
          <span className="ff-count-bar">
            <span style={{ width: `${((card.index + 1) / 6) * 100}%` }} />
          </span>
          <span dir="ltr">{card.index + 1} / 6</span>
        </div>
        <div className="ff-deck">
          {CARDS.map((c, i) => (
            <div
              key={c.de}
              className="ff-card"
              data-place={i < card.index ? "gone" : i === card.index ? "now" : "next"}
              data-flipped={(i === card.index && card.flipped) || i < card.index || undefined}
            >
              <div className="ff-card-face ff-card-front">
                <small>{LINES.word[lang]}</small>
                <b dir="ltr">{c.de}</b>
                <span>{LINES.tap[lang]}</span>
              </div>
              <div className="ff-card-face ff-card-back">
                <small>{LINES.meaning[lang]}</small>
                <b dir={ar ? "rtl" : "ltr"}>{meaningOf(c)}</b>
              </div>
            </div>
          ))}
        </div>
        <div className="ff-dots" dir="ltr">
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} data-on={i === card.index || undefined} />
          ))}
        </div>
        <WinFoot lang={lang} ready={card.flipped} />
      </div>

      {/* The exercises window */}
      <div
        className="ff-win ff-win-practice"
        data-in={practiceOpen || undefined}
        dir={ar ? "rtl" : "ltr"}
      >
        <div className="ff-win-head">
          <ListChecks size={15} strokeWidth={2.2} />
          {LINES.practice[lang]}
          <span className="ff-win-x">×</span>
        </div>
        {at("q1") ? (
          <div key={q} className="ff-quiz">
            <p className="ff-quiz-step">
              {ar ? `السؤال ${q + 1} من 3` : `Question ${q + 1} of 3`}
              <span className="ff-quiz-dots" dir="ltr">
                {[0, 1, 2].map((i) => (
                  <i key={i} data-on={i <= q || undefined} />
                ))}
              </span>
            </p>
            <p className="ff-quiz-q">{QUESTIONS[q].q[lang]}</p>
            <ul className="ff-options">
              {QUESTIONS[q].options[lang].map((o, i) => {
                const right = i === QUESTIONS[q].right;
                return (
                  <li key={o} data-right={(picked && right) || undefined}>
                    <span className="ff-opt-letter">{ar ? "أبجد"[i] : "abcd"[i]}</span>
                    <span dir="auto">{o}</span>
                    {picked && right ? (
                      <span className="ff-opt-ok">{LINES.right[lang]} ✓</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="ff-making">
            <i />
            {LINES.making[lang]}
          </p>
        )}
        <WinFoot lang={lang} ready={picked} />
      </div>

      {/* The pointer */}
      {spot ? (
        <span
          className="ff-pointer"
          data-drag={(at("select") && !at("emith")) || undefined}
          style={{
            transform: `translate(${SPOTS[layout][spot][0]}px, ${SPOTS[layout][spot][1]}px)`,
          }}
        >
          {tap ? <span key={tap} className="ff-tap" /> : null}
          <svg viewBox="0 0 24 24" width="26" height="26">
            <path d="M4 2.5 20 13l-7.2 1.4L9.6 21z" />
          </svg>
        </span>
      ) : null}

      {/* The end */}
      <div className="ff-end" data-in={at("end") || undefined}>
        <span className="ff-end-mark">
          <UzyraMark />
        </span>
        <p dir={ar ? "rtl" : "ltr"}>{LINES.end[lang]}</p>
      </div>
    </div>
  );
}

/** The two quiet buttons at the foot of a study window, as in the app. Drawn, not pressable:
 *  "Next" darkens once the card is turned or the answer is in. */
function WinFoot({ lang, ready }: { lang: Lang; ready: boolean }) {
  return (
    <div className="ff-win-foot">
      <span>{LINES.prev[lang]}</span>
      <span data-ready={ready || undefined}>{LINES.next[lang]}</span>
    </div>
  );
}
