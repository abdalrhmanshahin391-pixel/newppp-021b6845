import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowRight, X } from "lucide-react";
import { SplashField } from "@/components/language/SplashField";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { EMITH_TIPS, type TipPose } from "@/lib/emith-tips-content";
import { openUzywaTour } from "@/lib/uzywa-tour";
import "./emith-tips.css";

const COPY = {
  en: {
    region: "A tip from Emith",
    label: "Emith's tip",
    close: "Close the tip",
    next: "Next tip",
  },
  ar: { region: "نصيحة من إيمث", label: "نصيحة إيمث", close: "سكّر النصيحة", next: "نصيحة ثانية" },
} as const;

/**
 * Emith's tip card: the books page's black (#0c0c10) with its field of white marks ringing out
 * from Emith's round blue portal, one short tip in white, an optional white pill to the place the
 * tip talks about, «Next tip», and a × that hides it for the rest of the visit. It sits where the
 * cookie banner sits (bottom corner; a card across the bottom on phones), does not take focus and
 * leaves the page usable.
 */
/** Where Emith's glasses sit in each pose's picture (share of width, share of height). */
const FACE: Record<TipPose, { x: number; y: number }> = {
  stand: { x: 0.64, y: 0.418 },
  think: { x: 0.518, y: 0.428 },
  idea: { x: 0.479, y: 0.424 },
  teach: { x: 0.426, y: 0.444 },
  cheer: { x: 0.528, y: 0.442 },
  listen: { x: 0.504, y: 0.522 },
  laptop: { x: 0.542, y: 0.635 },
};

export function EmithTipCard({
  tip,
  onClose,
  onNext,
}: {
  tip: number;
  onClose: () => void;
  onNext: () => void;
}) {
  const lang = useUiLanguage();
  const copy = COPY[lang];
  const item = EMITH_TIPS[tip % EMITH_TIPS.length];
  const portal = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const [still, setStill] = useState(true);
  const [room, setRoom] = useState(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // The card floats over the page's last lines, so leave that much room under the footer: the
  // footer's links («Cookie settings» too) can always be scrolled clear of it.
  useEffect(() => {
    const node = card.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      // Height plus the gap to the screen's edge, read without the arrival's slide.
      const gap = parseFloat(getComputedStyle(node).bottom) || 0;
      setRoom(Math.ceil(node.offsetHeight + gap + 12));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const action = item.action;
  return (
    <>
      <div className="uz-tip-room" aria-hidden="true" style={{ height: room }} />
      <aside
        ref={card}
        className="uz-tip"
        dir={lang === "ar" ? "rtl" : "ltr"}
        aria-label={copy.region}
        data-tip={item.id}
      >
        {!still && <SplashField key={item.id} origin={portal} quiet={words} tone="white" />}
        <span ref={portal} className="uz-tip-portal" aria-hidden="true">
          <img
            key={item.pose}
            src={`/media/home/emith/emith-${item.pose}.webp`}
            alt=""
            width={568}
            height={694}
            decoding="async"
            draggable={false}
            style={{ "--fx": FACE[item.pose].x, "--fy": FACE[item.pose].y } as CSSProperties}
          />
        </span>
        <div ref={words} className="uz-tip-words" key={item.id}>
          <p className="uz-tip-topic">
            <span>{copy.label}</span>
            <span aria-hidden="true">·</span>
            <span>{item.topic[lang]}</span>
          </p>
          <p className="uz-tip-text">{item.text[lang]}</p>
          <div className="uz-tip-actions">
            {action?.kind === "link" && (
              <Link
                to={action.to as LinkProps["to"]}
                search={action.search as LinkProps["search"]}
                className="uz-tip-go"
              >
                {action.label[lang]}
              </Link>
            )}
            {action?.kind === "tour" && (
              <button type="button" className="uz-tip-go" onClick={() => openUzywaTour()}>
                {action.label[lang]}
              </button>
            )}
            <button type="button" className="uz-tip-next" onClick={onNext}>
              {copy.next}
              <ArrowRight size={15} aria-hidden="true" className="uz-tip-arrow" />
            </button>
          </div>
        </div>
        <button type="button" className="uz-tip-close" aria-label={copy.close} onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </aside>
    </>
  );
}
