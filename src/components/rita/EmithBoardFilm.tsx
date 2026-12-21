// Emith on the free conversation's empty board (Dec 2026, the owner's pick): three short hand-drawn
// films that take turns until something is written there. She peeks over a book; she writes hello in
// the air and blows it away; she waits for an answer and jumps when it is right. Dark lines and
// Uzywa's blue on the white paper, always facing the learner. Each time a board opens empty it
// starts with the next film. Reduced motion: one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "./emith-film/films.ts";

const NS = "http://www.w3.org/2000/svg";
const PAINT: Record<Fill, string> = { ink: "#121212", bg: "#fff", blue: "#2b6df0", white: "#fff" };
const TURN_KEY = "uzywa-board-film";

/** The film after the one this browser started with last time. */
function nextTurn(count: number): number {
  try {
    const last = Number(window.localStorage.getItem(TURN_KEY) ?? count - 1);
    const turn = Number.isInteger(last) && last >= 0 ? (last + 1) % count : 0;
    window.localStorage.setItem(TURN_KEY, String(turn));
    return turn;
  } catch {
    return 0;
  }
}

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
          const nodes: { path: SVGPathElement; d: string; fill: string; o: number }[] = [];
          let turn = nextTurn(FILM_COUNT);
          let film = makeFilm(turn, learning);
          const show = () => {
            svg.setAttribute("viewBox", film.box.join(" "));
            svg.dataset.film = String(turn);
            svg.toggleAttribute("data-cut", film.cut);
          };
          const draw = (clock: number) => {
            const layers = filmFrame(film, clock);
            layers.forEach((layer, k) => {
              let node = nodes[k];
              if (!node) {
                const path = svg.appendChild(document.createElementNS(NS, "path"));
                node = nodes[k] = { path, d: "", fill: "", o: 1 };
              }
              if (node.d !== layer.d) node.path.setAttribute("d", (node.d = layer.d));
              const fill = PAINT[layer.fill];
              if (node.fill !== fill) node.path.setAttribute("fill", (node.fill = fill));
              if (node.o !== layer.o) node.path.setAttribute("opacity", String((node.o = layer.o)));
            });
            for (let k = layers.length; k < nodes.length; k++) {
              if (nodes[k].d) nodes[k].path.setAttribute("d", (nodes[k].d = ""));
            }
          };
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
      <svg ref={art} viewBox="0 0 500 500" preserveAspectRatio="xMidYMax meet" />
    </div>
  );
}
