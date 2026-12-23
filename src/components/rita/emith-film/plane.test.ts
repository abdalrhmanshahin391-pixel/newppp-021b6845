import assert from "node:assert/strict";
import test from "node:test";
import { planeFilm, route } from "./plane.ts";
import type { Pt } from "./pen.ts";

// The words' reach on each side of her, in the drawing's units: laptop, phone, the smallest phone.
const WORDS = [
  { left: -224, right: 383 },
  { left: -225, right: 381 },
  { left: -238, right: 412 },
];

test("every moment is a picture with real numbers in it", () => {
  for (const thick of [1, 1.2]) {
    const film = planeFilm(thick);
    for (const words of WORDS) {
      film.fly(words);
      for (let t = 0; t < film.T; t += 0.1) {
        const layers = film.scene(t, 1);
        assert.ok(layers.length > 15);
        for (const layer of layers) {
          assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/);
          assert.ok(["ink", "bg", "blue"].includes(layer.fill));
        }
      }
    }
    for (let k = 0; k <= 1; k += 0.05)
      for (const layer of film.scene(0, 1, k)) assert.doesNotMatch(layer.d, /NaN|Infinity/);
  }
});

test("a loop ends where it began", () => {
  const film = planeFilm();
  assert.deepEqual(film.scene(film.T, 1), film.scene(0, 1));
});

test("the plane goes round the words and never through them", () => {
  for (const words of WORDS) {
    const from: Pt = [98, -124],
      to: Pt = [-40, -190],
      way = route(from, to, words);
    assert.deepEqual(way.at(0), from);
    assert.deepEqual(way.at(way.L), to);
    let over = false,
      under = false;
    for (const [x, y] of way.points) {
      // The letters stand 45 units over the line and hang 15 under it; the plane is about 15 each way.
      if (x > words.left - 8 && x < words.right + 8) {
        assert.ok(y < -58 || y > 28, `at ${x} ${y} it would touch a letter`);
        over ||= y < -58 && x > 200;
        under ||= y > 28 && x < 0;
      }
      assert.ok(x > words.left - 60 && x < words.right + 60, `${x} is too far out`);
      assert.ok(y < 48, `${y} is too low, the headline is there`);
    }
    assert.ok(over && under);
  }
});

test("all of her stays in the place kept for her", () => {
  const film = planeFilm(); // while she holds it, the plane's nose may point out over the name
  const [x0, y0, w, h] = film.box;
  for (let t = 0; t < 1.8; t += 0.1)
    for (const layer of film.scene(t))
      for (const [, x, y] of layer.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
        assert.ok(+x > x0 - 1 && +x < x0 + w + 16, `x ${x} at ${t}`);
        assert.ok(+y > y0 - 1 && +y < y0 + h + 2, `y ${y} at ${t}`);
      }
});
