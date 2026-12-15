import { createContext, useContext, useEffect, useRef, useState, type Ref } from "react";

/** Emith's poses, cut from her sprite sheet (the same files as the home page's Emith card). */
export const EMITH_POSES = [
  "wave",
  "idea",
  "teach",
  "think",
  "laptop",
  "listen",
  "cheer",
  "stand",
] as const;
export type EmithPose = (typeof EMITH_POSES)[number];

const src = (pose: EmithPose) => `/media/home/emith/emith-${pose}.webp`;
const CYCLE_MS = 2800;

/**
 * How a form tells Emith what is happening: waving on sign-in, thinking over a mistake, at her
 * laptop while the server answers, cheering when an email is on its way. The frame owns the pose;
 * a panel only says which one fits its moment.
 */
const MoodContext = createContext<(pose: EmithPose) => void>(() => {});
export const EmithMoodProvider = MoodContext.Provider;

export function useEmithMood(pose: EmithPose) {
  const set = useContext(MoodContext);
  useEffect(() => {
    set(pose);
  }, [pose, set]);
}

/** A pose's picture, decoded before it is shown so a change never flashes an empty frame. */
function preload(pose: EmithPose): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  const img = new Image();
  img.src = src(pose);
  return (img.decode?.() ?? Promise.resolve()).catch(() => {});
}

/**
 * Emith on the welcome and sign-in pages, on the black field: her pose, a soft blue light behind
 * her navy suit, a slow float, and a small hop each time the pose changes. A tap plays her next pose
 * (until the page's moment changes it). `cycle` (the welcome page) plays every pose in turn.
 * Decorative: the words on the page carry the meaning, so she is hidden from screen readers and
 * left out of the tab order.
 */
export function AuthEmith({
  pose,
  cycle = false,
  className = "",
  figureRef,
}: {
  pose: EmithPose;
  cycle?: boolean;
  className?: string;
  figureRef?: Ref<HTMLSpanElement>;
}) {
  // A tap (or the welcome page's turn) moves `step` poses past the page's pose.
  const [step, setStep] = useState(0);
  const target = EMITH_POSES[(EMITH_POSES.indexOf(pose) + step) % EMITH_POSES.length];
  const [shown, setShown] = useState<EmithPose>(target);
  const [loaded, setLoaded] = useState<EmithPose[]>([target]);
  const hop = useRef<HTMLSpanElement>(null);

  // The page's moment changed: that pose wins over any tap.
  useEffect(() => {
    if (!cycle) setStep(0);
  }, [pose, cycle]);

  // The welcome page plays every pose in turn, only while the tab is visible.
  useEffect(() => {
    if (!cycle) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setStep((s) => s + 1);
    }, CYCLE_MS);
    return () => window.clearInterval(id);
  }, [cycle]);

  // Show the new pose once its picture is ready.
  useEffect(() => {
    if (target === shown) return;
    let live = true;
    void preload(target).then(() => {
      if (!live) return;
      setLoaded((list) => (list.includes(target) ? list : [...list, target]));
      setShown(target);
    });
    return () => {
      live = false;
    };
  }, [target, shown]);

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
        { transform: "translateY(-14%) scale(0.97, 1.03)", offset: 0.38 },
        { transform: "translateY(0) scale(1.04, 0.96)", offset: 0.72 },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 440, easing: "cubic-bezier(0.34, 1.2, 0.64, 1)" },
    );
  }, [shown]);

  return (
    <span ref={figureRef} className={`ua-emith ${className}`} aria-hidden="true">
      <span className="ua-emith-light" />
      <button
        type="button"
        tabIndex={-1}
        className="ua-emith-tap"
        onClick={() => setStep((s) => s + 1)}
      >
        <span ref={hop} className="ua-emith-hop">
          <span className="ua-emith-float">
            {loaded.map((name) => (
              <img
                key={name}
                src={src(name)}
                alt=""
                width={568}
                height={694}
                decoding="async"
                draggable={false}
                data-on={name === shown || undefined}
              />
            ))}
          </span>
        </span>
      </button>
    </span>
  );
}
