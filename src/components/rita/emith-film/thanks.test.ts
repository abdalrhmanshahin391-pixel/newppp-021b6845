import assert from "node:assert/strict";
import test from "node:test";
import { THANKS, thanksFilm } from "./thanks.ts";

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

test("every moment of Emith's thank-you is a picture with real numbers in it, inside its frame", () => {
  const film = thanksFilm(1.3);
  const [left, top, width, height] = film.box;
  for (let t = 0; t < THANKS; t += 0.05) {
    const layers = film.scene(t, 1);
    assert.ok(layers.length > 30);
    for (const { d } of layers) {
      assert.doesNotMatch(d, /NaN|Infinity|undefined/, `at ${t}`);
      const at = numbers(d);
      for (let i = 0; i < at.length; i += 2) {
        assert.ok(at[i] > left && at[i] < left + width, `x ${at[i]} at ${t}`);
        assert.ok(at[i + 1] > top && at[i + 1] < top + height, `y ${at[i + 1]} at ${t}`);
      }
    }
  }
  for (let k = 0; k <= 1; k += 0.05)
    for (const layer of film.scene(0, 1, k)) assert.doesNotMatch(layer.d, /NaN|Infinity/);
});

test("it ends where it begins", () => {
  const film = thanksFilm();
  assert.deepEqual(film.scene(THANKS, 1), film.scene(0, 1));
});
