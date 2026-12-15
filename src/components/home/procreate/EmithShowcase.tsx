import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { useDashVortex } from "./use-dash-vortex";
import "./emith-showcase.css";

/** Emith's poses (cut from her sprite sheet), in the order she plays them. */
const POSES = ["wave", "idea", "teach", "think", "laptop", "listen", "cheer", "stand"] as const;
const POSE_MS = 2800;
const TITLE = "Meet Emith.";
const TYPE_MS = 70;

/**
 * The end of the home page: a big black card where Emith, Uzywa's study partner in lessons and
 * books, stands large on the right, cycling through her poses with a small hop. Around her a field
 * of blue dashes turns slowly, brighter on a ring around her and near the pointer; a tap on her
 * plays her next pose and throws the dashes outwards. The title types itself in with a blue caret.
 *
 * The field is our own 2D canvas: one pass per frame, dashes batched by brightness. It runs only
 * while the card is on screen and the tab is visible; reduced motion draws one still frame, keeps
 * one pose and skips the typing.
 */
export function EmithShowcase() {
  const card = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLButtonElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const hop = useRef<HTMLSpanElement>(null);
  const burst = useRef(0);
  const [pose, setPose] = useState(0);
  const [shown, setShown] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // The title types in, and the poses start, the first time the card is well in view.
  useEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const next = () => setPose((p) => (p + 1) % POSES.length);

  // A new pose lands with a hop (skipped for reduced motion and on the first paint).
  const firstPose = useRef(true);
  useEffect(() => {
    if (firstPose.current) {
      firstPose.current = false;
      return;
    }
    if (reduced || !hop.current?.animate) return;
    hop.current.animate(
      [
        { transform: "translateY(0) scale(1, 1)" },
        { transform: "translateY(-18px) scale(0.97, 1.03)", offset: 0.38 },
        { transform: "translateY(0) scale(1.04, 0.96)", offset: 0.72 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 440, easing: "cubic-bezier(0.34, 1.2, 0.64, 1)" },
    );
  }, [pose, reduced]);

  // Poses play on their own while the card is on screen.
  useEffect(() => {
    if (!shown || reduced) return;
    const el = card.current;
    let onScreen = true;
    const io =
      el && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => (onScreen = entry.isIntersecting))
        : null;
    if (el) io?.observe(el);
    const id = window.setInterval(() => {
      if (onScreen && document.visibilityState === "visible") next();
    }, POSE_MS);
    return () => {
      window.clearInterval(id);
      io?.disconnect();
    };
  }, [shown, reduced]);

  useDashVortex({ card, canvas, figure, copy, burst });

  const onTap = () => {
    burst.current = 1;
    next();
  };

  return (
    <section className="uz-emith" aria-labelledby="uz-emith-title" dir="ltr" lang="en">
      <div ref={card} className="uz-emith-card" data-shown={shown || undefined}>
        <canvas ref={canvas} className="uz-emith-field" aria-hidden="true" />
        <div ref={copy} className="uz-emith-copy">
          <p className="uz-emith-eyebrow">Your study partner</p>
          <h2 id="uz-emith-title" className="uz-emith-title">
            <span className="uz-emith-sr">{TITLE}</span>
            <span aria-hidden="true">
              {[...TITLE].map((ch, i) => (
                <span
                  key={i}
                  className={i === TITLE.length - 1 ? "uz-emith-ch uz-emith-last" : "uz-emith-ch"}
                  style={{ "--i": i, "--type": `${TYPE_MS}ms` } as CSSProperties}
                >
                  {ch}
                </span>
              ))}
            </span>
          </h2>
          <p className="uz-emith-lead">
            Emith walks you through every lesson and every book in Uzywa. She explains the hard
            parts, quizzes you on the rest, and cheers when it clicks.
          </p>
          <Link to="/learn" className="uz-emith-button">
            Start learning
          </Link>
        </div>
        <button
          ref={figure}
          type="button"
          className="uz-emith-figure"
          onClick={onTap}
          aria-label="Emith, your Uzywa study partner. Tap to see her next move."
        >
          <span ref={hop} className="uz-emith-hop">
            <span className="uz-emith-float">
              {POSES.map((name, i) => (
                <img
                  key={name}
                  src={`/media/home/emith/emith-${name}.webp`}
                  alt=""
                  width={568}
                  height={694}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  data-on={i === pose || undefined}
                />
              ))}
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}
