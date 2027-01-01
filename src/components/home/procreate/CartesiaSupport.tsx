import { useCallback, useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useOnceInView, useReducedMotion } from "./ag-hooks";
import { LINE, wavePath, type Half } from "./cartesia-wave";
import "./cartesia-support.css";

/**
 * Cartesia's own Startups lockup, the file from cartesia.ai/brand exactly as they give it: never
 * redrawn, recoloured, cropped or given an effect, and always on plain white with room around it.
 */
const LOGO = "/home/cartesia/cartesia-startups-primary.svg";

const WORDS = {
  ar: {
    by: "بدعم من",
    lead: "لما تحكي مع يوزيوا مباشرة، الصوت اللي بيجاوبك من Cartesia.",
    play: "اسمع صوتها",
    stop: "وقّف الصوت",
    line: "«هاد معناها، وهيك بتنلفظ.»",
    note: "الموجة فوق هي هالجملة، بصوت يوزيوا.",
  },
  en: {
    by: "Supported by",
    lead: "When you talk with Uzywa live, the voice that answers you is made with Cartesia.",
    play: "Hear her voice",
    stop: "Stop the voice",
    line: "“This is what it means, and this is how you say it.”",
    note: "The wave above is that sentence, in Uzywa’s voice and Jordanian Arabic.",
  },
} as const;

function Wave({ half }: { half: Half }) {
  const d = wavePath(half);
  return (
    <svg
      className="uz-ct-wave"
      data-half={half}
      viewBox="0 0 56 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path className="uz-ct-bars" d={d} />
      <path className="uz-ct-spoken" d="" />
    </svg>
  );
}

/**
 * Right under the owner's film: Cartesia Startups supports Uzywa. A real sentence in Uzywa's voice
 * crosses the page as a sound wave, and the logo stands in the sentence's own pause: the wave falls
 * silent, the logo has its quiet, and the voice goes on behind it. The first time it is seen, the
 * wave is «spoken» without sound, at the speed she said it, and the logo appears in the pause. The
 * button plays the recording and the wave turns blue as she speaks. On phones and upright tablets
 * the two halves stand above and below the logo.
 *
 * Nothing moves once the sentence is over, and nothing is fetched before the button is pressed.
 * Reduced motion: everything is there at once.
 */
export function CartesiaSupport() {
  const lang = useUiLanguage();
  const words = WORDS[lang];
  const reduced = useReducedMotion();
  const sound = useRef<HTMLAudioElement | null>(null);
  const frame = useRef(0);
  const [seen, setSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const stage = useOnceInView<HTMLDivElement>(0.72, () => setSeen(true));

  const draw = useCallback(
    (name: "bars" | "spoken", now: number) => {
      for (const half of ["before", "after"] as const) {
        stage.current
          ?.querySelector(`[data-half="${half}"] .uz-ct-${name}`)
          ?.setAttribute("d", wavePath(half, now, name === "bars" ? "grown" : "spoken"));
      }
    },
    [stage],
  );

  // The first time: the sentence is spoken without sound, and the logo comes in its pause.
  useEffect(() => {
    if (reduced) {
      draw("bars", Infinity);
      setReady(true);
      return;
    }
    if (!seen) {
      draw("bars", 0);
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (time: number) => {
      start ||= time;
      const now = LINE.before.from + (time - start) / 1000;
      draw("bars", now);
      if (now >= LINE.before.to - 0.1) setReady(true);
      if (now < LINE.end + 0.4) raf = requestAnimationFrame(tick);
      else draw("bars", Infinity);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, reduced, draw]);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    sound.current?.pause();
    setPlaying(false);
  }, []);

  useEffect(() => {
    const onHide = () => document.hidden && stop();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      cancelAnimationFrame(frame.current);
      sound.current?.pause();
    };
  }, [stop]);

  const press = () => {
    if (playing) {
      stop();
      return;
    }
    const audio = (sound.current ??= new Audio(LINE.src));
    audio.currentTime = 0;
    draw("spoken", 0);
    setPlaying(true);
    const follow = () => {
      draw("spoken", audio.currentTime);
      if (audio.ended || audio.currentTime >= LINE.end) stop();
      else frame.current = requestAnimationFrame(follow);
    };
    audio.play().then(() => {
      if (!audio.paused) frame.current = requestAnimationFrame(follow);
    }, stop);
  };

  return (
    <section
      className="uz-ct"
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
      aria-labelledby="uz-ct-title"
    >
      <div
        ref={stage}
        className="uz-ct-stage"
        data-ready={ready || undefined}
        data-playing={playing || undefined}
      >
        <Wave half="before" />
        <h2 id="uz-ct-title" className="uz-ct-title">
          <span>{words.by}</span>{" "}
          <img
            className="uz-ct-logo"
            src={LOGO}
            alt="Cartesia Startups"
            width={600}
            height={100}
            decoding="async"
          />
        </h2>
        <Wave half="after" />
      </div>
      <div className="uz-ct-words">
        <p className="uz-ct-lead">{words.lead}</p>
        <button type="button" className="uz-ct-play" onClick={press}>
          {playing ? (
            <Square size={15} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          ) : (
            <Play size={17} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          )}
          {playing ? words.stop : words.play}
        </button>
        <p className="uz-ct-note">
          <span>{words.line}</span> {words.note}
        </p>
      </div>
    </section>
  );
}
