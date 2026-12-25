import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Layers, ListChecks, Mic, type LucideIcon } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useOnceInView } from "./ag-hooks";
import "./feature-videos.css";

type Lang = "ar" | "en";
type Text = Record<Lang, string>;

type Clip = {
  id: string;
  Icon: LucideIcon;
  kicker: Text;
  title: Text;
  text: Text;
  steps: Text[];
  cta: Text;
  to: string;
  /**
   * The owner's own screen recording, as it is: a phone-sized copy and a large one, each as MP4
   * (H.264, every browser with it) and WebM (VP9, for browsers without H.264). Paths without the
   * extension.
   */
  video: { small: string; large: string; poster: string; width: number; height: number };
  label: Text;
};

const CLIPS: Clip[] = [
  {
    id: "free-talk",
    Icon: Mic,
    kicker: { ar: "المحادثة الحرة", en: "Free talk" },
    title: {
      ar: "احكي بصوتك، واطلب أي إشي على اللوح.",
      en: "Talk out loud. Ask for anything on the board.",
    },
    text: {
      ar: "تدرّب على المحادثة بأي موضوع مع يوزيوا، معلمتك بالذكاء الاصطناعي. اطلب كلمات أو قاعدة، وهي بتكتبها لك على اللوح على اليمين، مرتبة زي الدرس.",
      en: "Practise speaking on any topic with Uzywa, your AI tutor. Ask for words or a grammar rule, and she writes them on the board on the right, laid out like a lesson.",
    },
    steps: [
      { ar: "احكي بصوتك عن أي موضوع", en: "Talk out loud about anything" },
      { ar: "اطلب كلمات أو قاعدة «على اليمين»", en: "Ask for words or a rule “on the right”" },
      { ar: "يوزيوا بتكتبها على اللوح قدامك", en: "Uzywa writes them on the board as you watch" },
    ],
    cta: { ar: "جرّب المحادثة الحرة", en: "Try free talk" },
    to: "/rita-conversations",
    video: {
      small: "/home/videos/free-talk-board-960",
      large: "/home/videos/free-talk-board-1600",
      poster: "/home/videos/free-talk-board-poster.jpg",
      width: 1600,
      height: 1034,
    },
    label: {
      ar: "تسجيل شاشة: المتعلم بيطلب كلمات فلسفة، ويوزيوا بتكتبها على اللوح على اليمين",
      en: "Screen recording: the learner asks for philosophy words, and Uzywa writes them on the board on the right",
    },
  },
  {
    id: "cards-practice",
    Icon: Layers,
    kicker: { ar: "فلاش كاردز", en: "Flashcards" },
    title: {
      ar: "حدّد أي جزء، وإيميث بتعمله فلاش كاردز.",
      en: "Select any part, and Emith turns it into flashcards.",
    },
    text: {
      ar: "من نفس المحادثة الحرة: حدّد الكلمات اللي على اللوح، اضغط على إيميث، واختار فلاش كاردز. كل كرت بتقلبه بتشوف معناه.",
      en: "Right inside free talk: select the words on the board, tap Emith, and pick flashcards. Flip each card to see what it means.",
    },
    steps: [
      { ar: "حدّد كلمات أو جمل من اللوح", en: "Select words or sentences on the board" },
      { ar: "اضغط على إيميث واختار فلاش كاردز", en: "Tap Emith and pick flashcards" },
      {
        ar: "اقلب الكروت بدون ما تطلع من المحادثة",
        en: "Flip the cards without leaving the conversation",
      },
    ],
    cta: { ar: "جرّبها بالمحادثة الحرة", en: "Try it in free talk" },
    to: "/rita-conversations",
    video: {
      small: "/home/videos/cards-practice-960",
      large: "/home/videos/cards-practice-1600",
      poster: "/home/videos/cards-practice-poster.jpg",
      width: 1600,
      height: 952,
    },
    label: {
      ar: "تسجيل شاشة: المتعلم بيحدد كلمات من اللوح، وإيميث بتعمل منها فلاش كاردز وتمارين",
      en: "Screen recording: the learner selects words on the board, and Emith makes flashcards and practice from them",
    },
  },
  {
    id: "questions",
    Icon: ListChecks,
    kicker: { ar: "الأسئلة", en: "Questions" },
    title: {
      ar: "امتحن حالك باللي على اللوح.",
      en: "Quiz yourself on what’s on the board.",
    },
    text: {
      ar: "حدّد الكلمات، اضغط على إيميث، واختار تمارين. بتعملك أسئلة اختيار من متعدد، وبعد كل جواب بتشرحلك ليش هو صح أو غلط.",
      en: "Select the words, tap Emith and pick Practice. She makes multiple-choice questions, and after each answer she explains why it’s right or wrong.",
    },
    steps: [
      { ar: "حدّد كلمات أو جمل من اللوح", en: "Select words or sentences on the board" },
      { ar: "اضغط على إيميث واختار تمارين", en: "Tap Emith and pick Practice" },
      {
        ar: "جاوب، وشوف الشرح، واحفظ الأسئلة في مختبر المحاضرات",
        en: "Answer, read why, and save the questions to Lecture Lab",
      },
    ],
    cta: { ar: "جرّب الأسئلة بالمحادثة الحرة", en: "Try it in free talk" },
    to: "/rita-conversations",
    video: {
      small: "/home/videos/questions-960",
      large: "/home/videos/questions-1600",
      poster: "/home/videos/questions-poster.jpg",
      width: 1600,
      height: 1034,
    },
    label: {
      ar: "تسجيل شاشة: المتعلم بيحدد كلمات من اللوح، وإيميث بتعمل منها أسئلة اختيار من متعدد وبتشرح الجواب",
      en: "Screen recording: the learner selects words on the board, and Emith makes multiple-choice questions from them and explains the answer",
    },
  },
];

/** Phones get the 960px copy; browsers that ignore `media` on a source take the first they can play. */
const SMALL = "(max-width: 767px)";

/**
 * The owner's screen recording, playing by itself like the product clips on big sites: muted,
 * looping, inline on iPhone, with no controls. It loads only as it nears the screen and pauses
 * off screen. If a phone refuses to autoplay (Low Power Mode), the first frame stays as a picture.
 */
function LoopVideo({ clip, lang }: { clip: Clip; lang: Lang }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    if (typeof IntersectionObserver === "undefined") {
      void video.play().catch(() => {});
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void video.play().catch(() => {});
        else video.pause();
      },
      { rootMargin: "120px 0px" },
    );
    io.observe(video);
    return () => io.disconnect();
  }, []);
  return (
    <div
      className="uz-fv-frame"
      style={{ aspectRatio: `${clip.video.width} / ${clip.video.height}` }}
    >
      <video
        ref={ref}
        className="uz-fv-video"
        muted
        loop
        playsInline
        preload="none"
        poster={clip.video.poster}
        width={clip.video.width}
        height={clip.video.height}
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        aria-label={clip.label[lang]}
      >
        <source src={`${clip.video.small}.mp4`} type="video/mp4" media={SMALL} />
        <source src={`${clip.video.small}.webm`} type="video/webm" media={SMALL} />
        <source src={`${clip.video.large}.mp4`} type="video/mp4" />
        <source src={`${clip.video.large}.webm`} type="video/webm" />
      </video>
    </div>
  );
}

function ClipSection({ clip, flip, lang }: { clip: Clip; flip: boolean; lang: Lang }) {
  const [shown, setShown] = useState(false);
  const copy = useOnceInView<HTMLDivElement>(0.85, () => setShown(true));
  const ar = lang === "ar";
  const titleId = `uz-fv-${clip.id}`;
  return (
    <section
      className="uz-fv"
      data-flip={flip || undefined}
      dir={ar ? "rtl" : "ltr"}
      lang={lang}
      aria-labelledby={titleId}
    >
      <div className="uz-fv-wrap">
        <div ref={copy} className="uz-fv-copy" data-shown={shown || undefined}>
          <p className="uz-fv-kicker">
            <clip.Icon size={16} strokeWidth={2.2} aria-hidden="true" />
            {clip.kicker[lang]}
          </p>
          <h2 id={titleId} className="uz-fv-title">
            {clip.title[lang]}
          </h2>
          <p className="uz-fv-text">{clip.text[lang]}</p>
          <ol className="uz-fv-steps">
            {clip.steps.map((step, i) => (
              <li key={i} style={{ ["--i" as string]: i }}>
                <span className="uz-fv-num" aria-hidden="true">
                  {i + 1}
                </span>
                {step[lang]}
              </li>
            ))}
          </ol>
          <Link to={clip.to} className="uz-fv-cta">
            {clip.cta[lang]}
            <ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
        <div className="uz-fv-media">
          <LoopVideo clip={clip} lang={lang} />
        </div>
      </div>
    </section>
  );
}

/**
 * Three sections after the hero, one per screen recording that the owner made of the real app
 * (Dec 2026): free talk with the board, flashcards made from it, then questions made from it. Each
 * has its own heading, short explanation and steps beside the recording, the second one mirrored.
 */
export function FeatureVideos() {
  const lang = useUiLanguage();
  return (
    <>
      {CLIPS.map((clip, i) => (
        <ClipSection key={clip.id} clip={clip} flip={i % 2 === 1} lang={lang} />
      ))}
    </>
  );
}
