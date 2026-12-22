// Emith on the free conversation's empty board (Dec 2026, the owner's pick): three short hand-drawn
// films that take turns until something is written there. She peeks over a book; she writes hello in
// the air and blows it away; she waits for an answer and jumps when it is right. Dark lines and
// Uzywa's blue on the ruled paper, always facing the learner. Each time a board opens empty it
// starts with the next film. Reduced motion: one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "./emith-film/films.ts";
import { nextTurn, painter } from "./emith-film/play.ts";

const PAINT: Record<Fill, string> = {
  ink: "#121212",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
const TURN_KEY = "uzywa-board-film";

export function EmithBoardFilm({ learning }: { learning: string | null }) {
  const art = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = art.current;
    if (!svg) return;
    let gone = false;
    let request = 0;
    // If the drawing can't be fetched, the paper stays empty; the board itself works as ever.
    void import("./emith-film/films.ts").then(
      ({ FILM_COUNT, FILM_IN, filmFrame, filmLength, makeFilm }) => {
        // From the next frame: a board that is gone by then has not used up a turn.
        if (!gone) request = requestAnimationFrame(start);
        function start() {
          if (gone || !svg) return;
          const paint = painter(svg, PAINT);
          let turn = nextTurn(TURN_KEY, FILM_COUNT);
          let film = makeFilm(turn, learning);
          const show = () => {
            svg.setAttribute("viewBox", film.box.join(" "));
            svg.dataset.film = String(turn);
          };
          const draw = (clock: number) => paint(filmFrame(film, clock));
          show();
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            draw(FILM_IN + film.still);
            return;
          }
          let clock = 0;
          let last = 0;
          let cost = 5;
          const tick = (now: number) => {
            request = requestAnimationFrame(tick);
            const step = last ? now - last : 0;
            // A slow device draws half the pictures at the same speed: the call comes first.
            if (last && step < (cost > 9 ? 30 : 12)) return;
            last = now;
            clock += Math.min(step, 100) / 1000;
            if (clock >= filmLength(film)) {
              clock = 0;
              turn = (turn + 1) % FILM_COUNT;
              film = makeFilm(turn, learning);
              show();
            }
            const from = performance.now();
            draw(clock);
            cost += (performance.now() - from - cost) * 0.08;
          };
          request = requestAnimationFrame(tick);
        }
      },
      () => undefined,
    );
    return () => {
      gone = true;
      cancelAnimationFrame(request);
      svg.replaceChildren();
    };
  }, [learning]);

  return (
    <div className="ft-board-film" aria-hidden="true">
      <svg ref={art} viewBox="0 0 500 500" preserveAspectRatio="xMidYMid meet" />
    </div>
  );
}
