import { useEffect, useRef, useState, type Ref } from "react";
import type { EmithPose } from "./emith-mood";

const src = (pose: EmithPose) => `/media/home/emith/emith-${pose}.webp`;

/** A pose's picture, decoded before it is shown so a change never flashes an empty frame. */
function preload(pose: EmithPose): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  const img = new Image();
  img.src = src(pose);
  return (img.decode?.() ?? Promise.resolve()).catch(() => {});
}

/**
 * Emith in a round portal, where the call window has Uzywa: a deep blue disc with a hairline rim,
 * a slow light running round its edge, and Emith from the waist up inside it, her raised arms and
 * head stepping out over the top of the disc. A new pose fades in with a small lift. Decorative:
 * the words on the page carry the meaning, so it is hidden from screen readers.
 */
export function AuthEmith({
  pose,
  className = "",
  figureRef,
}: {
  pose: EmithPose;
  className?: string;
  figureRef?: Ref<HTMLSpanElement>;
}) {
  const [shown, setShown] = useState<EmithPose>(pose);
  const [loaded, setLoaded] = useState<EmithPose[]>([pose]);

  // Show the new pose once its picture is ready.
  useEffect(() => {
    if (pose === shown) return;
    let live = true;
    void preload(pose).then(() => {
      if (!live) return;
      setLoaded((list) => (list.includes(pose) ? list : [...list, pose]));
      setShown(pose);
    });
    return () => {
      live = false;
    };
  }, [pose, shown]);

  // Warm the forms' first poses once the page is idle, so sign-in and sign-up open with Emith ready.
  useEffect(() => {
    const id = window.setTimeout(() => {
      void preload("stand");
      void preload("idea");
    }, 1200);
    return () => window.clearTimeout(id);
  }, []);

  const first = useRef(true);
  const lift = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    lift.current?.animate?.(
      [
        { transform: "translateY(6%) scale(0.96)", opacity: 0.6 },
        { transform: "translateY(0) scale(1)", opacity: 1 },
      ],
      { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [shown]);

  return (
    <span ref={figureRef} className={`ua-orb ${className}`} data-pose={shown} aria-hidden="true">
      <span className="ua-orb-glow" />
      <span className="ua-orb-disc" />
      <span className="ua-orb-run" />
      <span className="ua-orb-cut">
        <span ref={lift} className="ua-orb-lift">
          <span className="ua-orb-float">
            {loaded.map((name) => (
              <img
                key={name}
                src={src(name)}
                alt=""
                width={568}
                height={694}
                decoding="async"
                draggable={false}
                data-pose={name}
                data-on={name === shown || undefined}
              />
            ))}
          </span>
        </span>
      </span>
    </span>
  );
}
