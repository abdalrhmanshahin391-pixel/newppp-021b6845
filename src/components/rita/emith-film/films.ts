// The three films Emith plays on the free conversation's empty board, and how each one runs: it
// draws itself in, plays its loop once, rubs itself out and gives way to the next. Loaded only when
// an empty board is on screen (EmithBoardFilm.tsx).
import { bookFilm } from "./book.ts";
import { glassFilm } from "./glass.ts";
import { jumpFilm } from "./jump.ts";
import type { Film, Layer } from "./pen.ts";

export type { Fill, Film, Layer } from "./pen.ts";

export const FILM_COUNT = 3;
/** Seconds to draw a film in, to rub it out, and the empty paper before the next. */
export const FILM_IN = 2.3;
export const FILM_OUT = 0.7;
export const FILM_REST = 0.35;

/** Film 0, 1 or 2. In the second she writes hello in German to a German learner, else in English. */
export function makeFilm(index: number, learning: string | null): Film {
  if (index === 0) return bookFilm();
  if (index === 1) return glassFilm(learning === "de" ? "Hallo" : "Hello");
  return jumpFilm();
}

/** How long one showing of a film takes, from the empty paper to the empty paper. */
export const filmLength = (film: Film) => FILM_IN + film.T + FILM_OUT + FILM_REST;

/** The picture `clock` seconds into a showing. */
export function filmFrame(film: Film, clock: number): Layer[] {
  const seed = Math.floor(clock * 8.7) % 6; // the pen's wobble, about nine times a second
  if (clock < FILM_IN) return film.scene(0, seed, Math.max(0, Math.min(0.9999, clock / FILM_IN)));
  const t = clock - FILM_IN;
  if (t < film.T) return film.scene(t, seed);
  const out = (t - film.T) / FILM_OUT;
  return out >= 1 ? [] : film.scene(0, seed, Math.max(0, 0.9999 - out));
}
