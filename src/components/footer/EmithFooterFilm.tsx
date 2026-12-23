// The closing drawing of every page with the footer (Dec 2026, the owner's request): Emith lies on
// top of the big UZYWA letters and draws with the end of the blue line behind them. The line is in
// the page's HTML from the start, as it always was; the film is fetched only when the footer is
// near, takes the line's end, and plays only while it is on the screen. Reduced motion gets one
// still picture. Colours are the footer's own, so its dark version is a chalk drawing.
import { useEffect, useRef } from "react";
import type { Fill } from "@/components/rita/emith-film/pen";
import { nextTurn, painter } from "@/components/rita/emith-film/play";

const PAINT: Record<Fill, string> = {
  ink: "var(--uf-paper)",
  bg: "var(--uf-ink)",
  blue: "var(--uf-blue)",
  white: "#fff",
  sky: "var(--uf-blue)",
  mist: "var(--uf-blue)",
};
const TURN_KEY = "uzywa-footer-drawing";
const STILL_BOX = "0 0 1400 300";
const STILL_LINE = "M-70 240 C180 240 190 50 420 50 S780 270 1010 180 S1210 20 1470 20";

export function EmithFooterFilm() {
  const thread = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPathElement>(null);
  const figure = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);

  useEffect(() => {
    const back = thread.current;
    const path = line.current;
    const svg = figure.current;
    const group = lines.current;
    const art = back?.parentElement;
    if (!back || !path || !svg || !group || !art) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    let size: ResizeObserver | undefined;

    const start = async () => {
      const [{ ledgeFilm, DOODLE_COUNT, ROUND, GROUND, FEET }, { restingLine, linePath }] =
        await Promise.all([
          import("@/components/rita/emith-film/ledge"),
          import("@/components/rita/emith-film/footer-line"),
        ]);
      if (gone) return;
      const film = ledgeFilm();
      const paint = painter(group, PAINT);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let clock = still ? film.still : nextTurn(TURN_KEY, DOODLE_COUNT) * ROUND;

      const measure = () => {
        const page = art.getBoundingClientRect();
        const box = svg.getBoundingClientRect();
        const scale = box.width / film.box[2];
        const left = box.left - page.left - film.box[0] * scale;
        const top = box.top - page.top - film.box[1] * scale;
        const place = {
          width: page.width,
          ground: top + GROUND * scale,
          em: (page.height - top - GROUND * scale) / 0.7, // the letters stand 0.7em over the edge
          left,
          top,
          scale,
          feet: left + FEET * scale,
        };
        back.setAttribute("viewBox", `0 0 ${page.width} ${page.height}`);
        path.style.strokeWidth = String(Math.max(2, 4 * scale));
        return { place, rest: restingLine(place) };
      };
      let at = measure();
      const draw = () => {
        // The pen's wobble, about nine times a second.
        paint(film.scene(clock, still ? 0 : Math.floor(clock * 8.7) % 6));
        path.setAttribute("d", linePath(at.place, at.rest, clock));
      };
      draw();
      svg.dataset.film = "on";
      size = new ResizeObserver(() => {
        at = measure();
        draw();
      });
      size.observe(art);
      if (still) return;

      let last = 0;
      let cost = 5;
      const tick = (now: number) => {
        request = requestAnimationFrame(tick);
        const step = last ? now - last : 0;
        // A slow device draws half the pictures at the same speed: the page comes first.
        if (last && step < (cost > 9 ? 30 : 12)) return;
        last = now;
        clock = (clock + Math.min(step, 100) / 1000) % film.T;
        const from = performance.now();
        draw();
        cost += (performance.now() - from - cost) * 0.08;
      };
      watch = new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(request);
        last = 0;
        if (entry.isIntersecting) request = requestAnimationFrame(tick);
      });
      watch.observe(svg);
    };

    // If the drawing can't be fetched, the footer stays as it was: the line and the letters.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        start().catch(() => undefined);
      },
      { rootMargin: "900px 0px" },
    );
    near.observe(art);
    return () => {
      gone = true;
      near.disconnect();
      watch?.disconnect();
      size?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
      back.setAttribute("viewBox", STILL_BOX);
      path.setAttribute("d", STILL_LINE);
      path.style.strokeWidth = "";
    };
  }, []);

  return (
    <>
      <svg
        ref={thread}
        className="uz-footer-thread"
        viewBox={STILL_BOX}
        fill="none"
        preserveAspectRatio="none"
        focusable="false"
      >
        <path ref={line} d={STILL_LINE} />
      </svg>
      <svg ref={figure} className="uz-footer-emith" viewBox="-75 125 945 420" focusable="false">
        <g ref={lines} />
      </svg>
    </>
  );
}
