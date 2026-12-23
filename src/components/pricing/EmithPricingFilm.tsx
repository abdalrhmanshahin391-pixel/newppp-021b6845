// Emith beside the pricing page's title (Dec 2026, the owner's request): two hand-drawn films in
// one place, taking turns. She stands behind the card under her: up she pops with a hot mug that
// steams up her glasses, ducks down, and comes back with a bunch of balloons that pull her off her
// feet. The drawings are the free conversation board's (black ink, white, Uzywa's blue), with a
// white edge so they stand out on the dark page. Each visit starts with the other one. She stops
// when she is off the screen; reduced motion gets one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "@/components/rita/emith-film/pen";
import { nextTurn, painter } from "@/components/rita/emith-film/play";

const PAINT: Record<Fill, string> = {
  ink: "#121212",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
const TURN_KEY = "uzywa-pricing-film";

export function EmithPricingFilm() {
  const art = useRef<SVGSVGElement>(null);
  const figure = useRef<SVGGElement>(null);
  const edge = useRef<SVGPathElement>(null);
  const lines = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = art.current;
    const group = figure.current;
    const back = edge.current;
    const front = lines.current;
    if (!svg || !group || !back || !front) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    // If the drawing can't be fetched, its place stays empty; the page itself works as ever.
    void import("@/components/rita/emith-film/pricing-films").then(
      ({ FILM_COUNT, filmDrop, filmLength, filmTime, makeFilm, outline }) => {
        if (gone) return;
        const paint = painter(front, PAINT);
        let turn = nextTurn(TURN_KEY, FILM_COUNT);
        let film = makeFilm(turn);
        const show = () => {
          svg.setAttribute("viewBox", film.box.join(" "));
          svg.dataset.film = String(turn);
        };
        const draw = (t: number, drop: number) => {
          // The pen's wobble, about nine times a second.
          const layers = film.scene(t, Math.floor(t * 8.7) % 6);
          back.setAttribute("d", outline(layers));
          paint(layers);
          group.setAttribute("transform", `translate(0 ${Math.round(drop * 6200) / 10})`);
        };
        show();
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          draw(film.still, 0);
          return;
        }
        let clock = 0;
        let last = 0;
        let cost = 5;
        const tick = (now: number) => {
          request = requestAnimationFrame(tick);
          const step = last ? now - last : 0;
          // A slow device draws half the pictures at the same speed: the page comes first.
          if (last && step < (cost > 9 ? 30 : 12)) return;
          last = now;
          clock += Math.min(step, 100) / 1000;
          if (clock >= filmLength(film)) {
            clock = 0;
            turn = (turn + 1) % FILM_COUNT;
            film = makeFilm(turn);
            show();
          }
          const from = performance.now();
          draw(filmTime(film, clock), filmDrop(film, clock));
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
      cancelAnimationFrame(request);
      back.removeAttribute("d");
      front.replaceChildren();
    };
  }, []);

  return (
    <div className="pr-film" aria-hidden="true">
      <svg ref={art} viewBox="13 8 594 492" preserveAspectRatio="xMidYMax meet">
        <g ref={figure}>
          <path ref={edge} fill="#fff" stroke="#fff" strokeWidth={15} strokeLinejoin="round" />
          <g ref={lines} />
        </g>
      </svg>
    </div>
  );
}
