import assert from "node:assert/strict";
import test from "node:test";
import {
  FILM_COUNT,
  FILM_IN,
  filmDrop,
  filmLength,
  filmTime,
  makeFilm,
  outline,
} from "./pricing-films.ts";

const films = Array.from({ length: FILM_COUNT }, (_, i) => makeFilm(i));

test("every moment of both films is a picture with real numbers in it", () => {
  for (const film of films) {
    for (let clock = 0; clock < filmLength(film); clock += 0.1) {
      const layers = film.scene(filmTime(film, clock), 1);
      assert.ok(layers.length > 15);
      for (const layer of layers) {
        assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/);
        assert.ok(layer.o >= 0 && layer.o <= 1);
        assert.ok(["ink", "bg", "blue", "white", "sky", "mist"].includes(layer.fill));
      }
      assert.ok(outline(layers).length > 500, "a white edge round her");
    }
  }
});

test("a loop ends where it began", () => {
  for (const film of films) {
    assert.deepEqual(film.scene(film.T, 1), film.scene(0, 1));
    assert.equal(film.scene(film.still).length > 15, true);
  }
});

test("she starts and ends out of sight, and stands in her place in between", () => {
  for (const film of films) {
    assert.ok(Math.abs(filmDrop(film, 0) - 1) < 1e-9);
    assert.ok(Math.abs(filmDrop(film, FILM_IN)) < 1e-9);
    assert.equal(filmDrop(film, FILM_IN + film.T / 2), 0);
    assert.equal(filmDrop(film, filmLength(film)), 1);
    // Bouncing, she never shows where her jacket ends.
    for (let c = 0; c < filmLength(film); c += 0.01) assert.ok(filmDrop(film, c) > -0.08);
  }
});

test("nothing of her is cut at the sides or the top", () => {
  for (const film of films) {
    const [x0, y0, w] = film.box;
    for (let t = 0; t < film.T; t += 0.1) {
      for (const [, x, y] of outline(film.scene(t)).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
        assert.ok(+x > x0 + 7 && +x < x0 + w - 7, `x ${x} at ${t}`);
        assert.ok(+y > y0 + 7, `y ${y} at ${t}`);
      }
    }
  }
});
