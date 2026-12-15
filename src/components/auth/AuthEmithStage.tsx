import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDashVortex } from "@/components/home/procreate/use-dash-vortex";
import { EMITH_POSES, type EmithPose } from "./emith-mood";

const src = (pose: EmithPose) => `/media/home/emith/emith-${pose}.webp`;

/** Poses a tap on Emith plays in turn (her moods aside). */
const TAP_POSES: EmithPose[] = ["stand", "idea", "teach", "cheer", "listen", "think", "laptop"];
/** Calm poses: while a password is typed she closes her eyes instead («listen»), so she never peeks. */
const CALM: EmithPose[] = ["stand", "idea", "teach"];

const isPassword = (el: EventTarget | null) =>
  el instanceof HTMLInputElement &&
  (el.type === "password" || /password/.test(el.autocomplete || ""));

/**
 * The sign-in, sign-up and password pages, in the look of the home page's Emith card: Emith large
 * (no frame), a soft blue light behind her, and the home card's field of blue dashes turning round
 * her, dimmed behind the form. Her pose follows the page (`mood`): standing proud on sign-in, a
 * bright idea, then teaching through sign-up's steps, eyes shut while a password is typed, at her
 * laptop while the server answers, thinking over a mistake, arms up when it's done. A tap plays her
 * next pose and throws the dashes out, as on the home page.
 */
export function AuthEmithStage({ mood, children }: { mood: EmithPose; children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const figure = useRef<HTMLButtonElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const hop = useRef<HTMLSpanElement>(null);
  const burst = useRef(0);
  useDashVortex({ card, canvas, figure, copy, burst });

  // Eyes shut while the focus is in a password field.
  const [shut, setShut] = useState(false);
  useEffect(() => {
    const el = copy.current;
    if (!el) return;
    const onIn = (e: FocusEvent) => setShut(isPassword(e.target));
    const onOut = (e: FocusEvent) => {
      if (!isPassword(e.relatedTarget)) setShut(false);
    };
    el.addEventListener("focusin", onIn);
    el.addEventListener("focusout", onOut);
    return () => {
      el.removeEventListener("focusin", onIn);
      el.removeEventListener("focusout", onOut);
    };
  }, []);

  // A tap shows the next pose until the page's moment changes.
  const [tapped, setTapped] = useState<EmithPose | null>(null);
  useEffect(() => setTapped(null), [mood]);

  const pose: EmithPose = tapped ?? (shut && CALM.includes(mood) ? "listen" : mood);

  // A new pose lands with a hop (not on the first paint).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    hop.current?.animate?.(
      [
        { transform: "translateY(0) scale(1, 1)" },
        { transform: "translateY(-14px) scale(0.97, 1.03)", offset: 0.38 },
        { transform: "translateY(0) scale(1.04, 0.96)", offset: 0.72 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 440, easing: "cubic-bezier(0.34, 1.2, 0.64, 1)" },
    );
  }, [pose]);

  const onTap = () => {
    burst.current = 1;
    const at = TAP_POSES.indexOf(pose);
    setTapped(TAP_POSES[(at + 1) % TAP_POSES.length]);
  };

  return (
    <div ref={card} className="ua-stage">
      <canvas ref={canvas} className="ua-dashes" aria-hidden="true" />
      <section className="ua-body">
        <div className="ua-split">
          <button
            ref={figure}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="ua-hero"
            data-emith
            data-pose={pose}
            onClick={onTap}
          >
            <span ref={hop} className="ua-hero-hop">
              <span className="ua-hero-float">
                {/* Every pose at once (about 20 KB each), so a change never waits for its picture. */}
                {EMITH_POSES.map((name) => (
                  <img
                    key={name}
                    src={src(name)}
                    alt=""
                    width={568}
                    height={694}
                    decoding="async"
                    draggable={false}
                    fetchPriority={name === pose ? "high" : "low"}
                    data-on={name === pose || undefined}
                  />
                ))}
              </span>
            </span>
          </button>
          <div ref={copy} className="ua-form">
            {children}
          </div>
        </div>
      </section>
    </div>
  );
}
