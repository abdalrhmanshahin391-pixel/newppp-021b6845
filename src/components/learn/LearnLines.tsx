import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/home/procreate/ag-hooks";
import {
  basePixelRatio,
  budgetPixelRatio,
  canvasPixelRatio,
  frameDue,
  FramePacer,
  softwareRendering,
} from "@/lib/render-quality";

/* The drawings on the learning home's sheets: one hand, fine lines only. A voice, a climb, a deck. */

const LINES = 34;

/** How far line `t` (0 to 1) of the voice stands from the middle at `u` (0 to 1) across, at `s` seconds. */
function voice(u: number, t: number, s: number): number {
  const ends = Math.sin(Math.PI * u) ** 1.25;
  // It swells and rests the way speech does, never on a beat.
  const breath = 0.78 + 0.14 * Math.sin(s * 0.9) + 0.08 * Math.sin(s * 2.3 + 1);
  const wide = Math.sin(u * 7 + t * 2.6 - s * 0.55) * (0.35 + t * 0.9);
  const fine = 0.45 * Math.sin(u * 13 - t * 3.4 + s * 0.8);
  return ends * breath * (wide + fine);
}

/**
 * A ribbon of fine lines that moves like a voice. It draws only while `live` (its sheet is in front),
 * on screen and in a visible tab; with reduced motion it is drawn once.
 */
export function VoiceLines({ live }: { live: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const base = basePixelRatio();
    const pacer = new FramePacer(base);
    if (softwareRendering()) pacer.startLow();
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let seen = true;
    let ink: CanvasGradient | string = "#fff";

    const draw = (now: number) => {
      const s = now / 1000;
      const step = Math.max(8, width / 80);
      const middle = height * 0.5;
      const swing = Math.min(height * 0.27, width * 0.16);
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.15;
      for (let i = 0; i < LINES; i += 1) {
        const t = i / (LINES - 1);
        ctx.globalAlpha = 0.14 + 0.62 * Math.sin(t * Math.PI);
        ctx.beginPath();
        for (let x = 0; x <= width + step; x += step) {
          const y = middle + swing * voice(Math.min(1, x / width), t, s);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    const size = () => {
      width = el.clientWidth;
      height = el.clientHeight;
      const ratio = budgetPixelRatio(canvasPixelRatio(base, pacer.scale), width, height);
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const across = ctx.createLinearGradient(0, 0, width, 0);
      across.addColorStop(0, "#4f86ff");
      across.addColorStop(0.45, "#ffffff");
      across.addColorStop(0.75, "#b9d0ff");
      across.addColorStop(1, "#4f86ff");
      ink = across;
      draw(last || 2400);
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!frameDue(now, last, pacer.frameMs)) return;
      if (last && pacer.sample(now - last)) size();
      last = now;
      draw(now);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (live && seen && !reduced && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const shape = new ResizeObserver(size);
    shape.observe(el);
    const sight = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      run();
    });
    sight.observe(el);
    document.addEventListener("visibilitychange", run);
    run();
    return () => {
      cancelAnimationFrame(frame);
      shape.disconnect();
      sight.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, [live, reduced]);
  return <canvas ref={ref} className="lh-lines" aria-hidden="true" />;
}

/** The path's levels as a climb of arcs from the corner, the learner's own in full white. */
export function LevelLines({
  levels,
  level,
  rtl,
}: {
  levels: string[];
  level: string | null;
  rtl: boolean;
}) {
  const here = level ? levels.indexOf(level) : -1;
  const gap = 440 / Math.max(1, levels.length);
  const x = rtl ? 0 : 900;
  const inwards = rtl ? 1 : -1;
  // From near the edge, where the level's name has its own room, round to the foot.
  const arc = (r: number) => {
    const from = Math.min(1.1, 74 / r);
    return `M${x + inwards * r * Math.sin(from)} ${560 - r * Math.cos(from)}A${r} ${r} 0 0 ${rtl ? 1 : 0} ${x + inwards * r} 560`;
  };
  return (
    <svg
      className="lh-lines"
      viewBox="0 0 900 560"
      preserveAspectRatio={rtl ? "xMinYMax slice" : "xMaxYMax slice"}
      aria-hidden="true"
    >
      {levels.map((name, i) => {
        const middle = 98 + gap * i;
        return (
          <g
            key={name}
            data-here={i === here ? "" : undefined}
            data-past={i < here ? "" : undefined}
          >
            {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
              <path key={n} d={arc(middle + n * 7)} />
            ))}
            <text x={x + inwards * 30} y={560 - middle} textAnchor={rtl ? "start" : "end"}>
              {name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** A deck opened like a fan: what waits today. */
export function DeckLines({ rtl }: { rtl: boolean }) {
  return (
    <svg
      className="lh-lines"
      viewBox="0 0 900 560"
      preserveAspectRatio={rtl ? "xMinYMid slice" : "xMaxYMid slice"}
      aria-hidden="true"
    >
      <g transform={rtl ? "translate(900 0) scale(-1 1)" : undefined}>
        {Array.from({ length: 15 }, (_, i) => (
          <rect
            key={i}
            x={500}
            y={96}
            width={232}
            height={324}
            rx={26}
            opacity={0.16 + i * 0.056}
            transform={`rotate(${-46 + i * 5.2} 640 640)`}
          />
        ))}
      </g>
    </svg>
  );
}
