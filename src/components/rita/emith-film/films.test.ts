import assert from "node:assert/strict";
import test from "node:test";
import {
  FILM_COUNT,
  FILM_IN,
  FILM_OUT,
  filmFrame,
  filmLength,
  makeFilm,
  type Layer,
} from "./films.ts";

const films = Array.from({ length: FILM_COUNT }, (_, i) => makeFilm(i, "de"));
const drawn = (layers: Layer[]) => layers.map((layer) => layer.fill + layer.o + layer.d).join("|");

test("every moment of every film is a picture with real numbers in it", () => {
  for (const film of films) {
    for (let clock = 0; clock < filmLength(film); clock += 0.05) {
      for (const layer of filmFrame(film, clock)) {
        assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/);
        assert.ok(layer.o >= 0 && layer.o <= 1);
        assert.ok(["ink", "bg", "blue", "white"].includes(layer.fill));
      }
    }
  }
});

test("a film starts and ends on empty paper, and its loop ends where it began", () => {
  for (const film of films) {
    assert.equal(filmFrame(film, 0).filter((layer) => layer.fill !== "bg").length, 0);
    assert.deepEqual(filmFrame(film, FILM_IN + film.T + FILM_OUT + 0.01), []);
    assert.equal(drawn(film.scene(film.T, 1)), drawn(film.scene(0, 1)));
    // Reduced motion stands on a full picture.
    assert.ok(film.scene(film.still).length > 15);
  }
});

test("she writes hello in the language being learned", () => {
  const word = (learning: string | null) => drawn(makeFilm(1, learning).scene(5.5));
  assert.notEqual(word("de"), word("en"));
  assert.equal(word(null), word("en"));
});
