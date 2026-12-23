// Emith in the home page's first line, «Meet [Emith] Uzywa Ultra» (Dec 2026, the owner's request; she
// took the place of a small cube). She stands there small and whole; now and then she drops behind
// the headline onto the big cube, talks with it, and is bounced back into her line, whose two words
// close up behind her and open again (emith-film/visit.ts draws her). The words are the page's first
// paint, so she is fetched after them and draws herself into a place kept for her. She stops when she
// is off the screen; reduced motion gets one still picture and nothing else moves.
import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import type { OrbMode } from "@/components/rita-live/orb-dynamics";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";

const PAINT: Record<Fill, string> = {
  ink: "#121117",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
/** Seconds she takes to draw herself in. */
const DRAW_IN = 1.4;
/** The space left between the two words while she is away, in the line's own letter size. */
const WORD_SPACE = 0.26;

export function EmithHeroFilm({
  active,
  place,
  cube,
  levels,
  onMode,
}: {
  active: boolean;
  /** Her place between the words; the words are its neighbours. */
  place: RefObject<HTMLSpanElement | null>;
  /** The box of the big cube. */
  cube: RefObject<HTMLDivElement | null>;
  /** What the cube hears. */
  levels: MutableRefObject<OrbLevels>;
  onMode: (mode: OrbMode) => void;
}) {
  const art = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = art.current;
    const group = lines.current;
    const spot = place.current;
    const box = cube.current;
    const before = spot?.previousElementSibling as HTMLElement | null | undefined;
    const after = spot?.nextElementSibling as HTMLElement | null | undefined;
    if (!svg || !group || !spot || !box || !before || !after) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    let size: ResizeObserver | undefined;
    // If the drawing can't be fetched, the line is just its words; the page itself works as ever.
    void import("@/components/rita/emith-film/visit").then(
      ({ visitFilm, room, press, voice, TALL, VISIT, LEAVE, LAND, LAUNCH, HOME }) => {
        if (gone) return;
        const paint = painter(group, PAINT);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const shape = box.querySelector(".uz-cube-shape");
        let film = visitFilm();
        let thick = 1;
        let clock = 0;
        let mode: OrbMode = "idle";
        /** Her feet's place on the page's top, her size, and how far the words can close up. */
        let at = { x: 0, y: 0, scale: 0.3, close: 0, cube: { x: 0, y: 0, width: 0 } };
        const measure = () => {
          const page = svg.getBoundingClientRect();
          const mine = spot.getBoundingClientRect();
          const big = box.getBoundingClientRect();
          const scale = spot.offsetHeight / TALL;
          if (!scale) return;
          const pen = Math.min(1.5, Math.max(1, Math.round((0.36 / scale) * 20) / 20));
          if (pen !== thick) film = visitFilm((thick = pen));
          const type = parseFloat(getComputedStyle(before).fontSize);
          const gap = spot.offsetWidth + 2 * parseFloat(getComputedStyle(spot).marginLeft);
          at = {
            x: mine.left + mine.width / 2 - page.left,
            y: mine.bottom - page.top,
            scale,
            close: Math.max(0, (gap - type * WORD_SPACE) / 2),
            cube: {
              x: big.left + big.width / 2 - page.left,
              y: big.top - page.top,
              width: big.width,
            },
          };
          group.setAttribute("transform", `translate(${at.x} ${at.y}) scale(${scale})`);
        };
        /** The cube as she finds it now: it breathes and leans, and she rides on it. */
        const cubeNow = () => {
          const page = svg.getBoundingClientRect();
          const now = shape?.getBoundingClientRect();
          const top = now ? now.top - page.top : at.cube.y + at.cube.width * 0.12;
          const left = now ? now.left - page.left : at.cube.x - at.cube.width * 0.38;
          const x = at.cube.x + at.cube.width * 0.1;
          const unit = (px: number, from: number) => (px - from) / at.scale;
          return {
            seat: [unit(x, at.x), unit(top, at.y) + 3] as [number, number],
            left: unit(left, at.x),
            top: unit(top, at.y),
          };
        };
        const draw = () => {
          if (still) return paint(film.scene(film.still, cubeNow()));
          const t = Math.max(0, clock - DRAW_IN);
          const turn = t % VISIT;
          const down = press(turn);
          box.style.transform =
            Math.abs(down) > 0.002
              ? `scale(${(1 + 0.09 * down).toFixed(4)}, ${(1 - 0.15 * down).toFixed(4)})`
              : "";
          const closed = at.close * (1 - room(turn));
          const shift = Math.abs(closed) > 0.05 ? closed : 0;
          before.style.transform = shift ? `translateX(${shift.toFixed(2)}px)` : "";
          after.style.transform = shift ? `translateX(${(-shift).toFixed(2)}px)` : "";
          levels.current.input = Math.max(0, voice(turn));
          // While she is with it the cube listens: it neither spins nor hops under her.
          const next: OrbMode = turn > LEAVE - 1.6 && turn < HOME ? "listening" : "idle";
          if (next !== mode) onMode((mode = next));
          const where = turn >= LAND && turn < LAUNCH ? "cube" : "line";
          if (svg.dataset.where !== where) svg.dataset.where = where;
          // The pen's wobble, about nine times a second.
          const seed = Math.floor(clock * 8.7) % 6;
          paint(film.scene(t, cubeNow(), seed, Math.min(1, clock / DRAW_IN)));
        };
        measure();
        draw();
        svg.dataset.film = "on";
        size = new ResizeObserver(() => {
          measure();
          draw();
        });
        size.observe(svg);
        size.observe(spot);
        if (still) return;

        let last = 0;
        let cost = 5;
        const tick = (now: number) => {
          request = requestAnimationFrame(tick);
          const step = last ? now - last : 0;
          // A slow device draws half the pictures at the same speed: the page comes first.
          if (last && step < (cost > 9 ? 30 : 12)) return;
          last = now;
          clock += Math.min(step, 100) / 1000;
          const from = performance.now();
          draw();
          cost += (performance.now() - from - cost) * 0.08;
        };
        // She plays only while she is on the screen, and goes on from where she was.
        watch = new IntersectionObserver(([entry]) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entry.isIntersecting) request = requestAnimationFrame(tick);
        });
        watch.observe(svg);
      },
      () => undefined,
    );
    return () => {
      gone = true;
      watch?.disconnect();
      size?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      for (const el of [before, after, box]) el.style.transform = "";
      levels.current.input = 0;
      delete svg.dataset.film;
      delete svg.dataset.where;
    };
  }, [active, place, cube, levels, onMode]);

  return (
    <svg ref={art} className="uz-ultra-emith" aria-hidden="true" focusable="false">
      <g ref={lines} />
    </svg>
  );
}
