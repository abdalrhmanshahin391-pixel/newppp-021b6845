// The two films Emith plays on the pricing page, and how she comes and goes: she stands behind the
// card under her, so she pops up from behind it, plays her loop once, and ducks down again to come
// back with the other thing. Loaded only on that page (EmithPricingFilm.tsx).
import { balloonsFilm } from "./balloons.ts";
import { mugFilm } from "./mug.ts";
import { mod, smooth, type Film, type Layer } from "./pen.ts";

export type { Film } from "./pen.ts";

const FILMS = [mugFilm, balloonsFilm];
export const FILM_COUNT = FILMS.length;
/** Seconds to pop up, to duck down, and the empty place between the two. */
export const FILM_IN = 0.85;
export const FILM_OUT = 0.45;
export const FILM_REST = 0.2;

/** Film 0 (the hot mug) or 1 (the balloons). */
export const makeFilm = (index: number): Film => FILMS[index % FILM_COUNT]();

/** How long one showing takes, from the empty place to the empty place. */
export const filmLength = (film: Film) => FILM_IN + film.T + FILM_OUT + FILM_REST;

/** The moment of the loop `clock` seconds into a showing; she is already moving as she comes up. */
export const filmTime = (film: Film, clock: number) => mod(clock - FILM_IN, film.T);

/** How far down behind the card she is: 0 in her place, 1 out of sight, a little under 0 as she bounces. */
export function filmDrop(film: Film, clock: number): number {
  if (clock < FILM_IN) {
    const u = Math.max(0, clock / FILM_IN) - 1;
    return -(2.1 * u * u * u + 1.1 * u * u); // eases in past her place and settles
  }
  const u = (clock - FILM_IN - film.T) / FILM_OUT;
  if (u <= 0) return 0;
  return u >= 1 ? 1 : u * u * u - 0.03 * Math.sin(Math.PI * smooth(u * 2)); // up a touch, then down
}

/** Her outline, for the white edge that lifts her off the dark page. */
export const outline = (layers: Layer[]) => {
  let d = "";
  for (const layer of layers) if (layer.alone && layer.fill !== "ink") d += layer.d;
  return d;
};
