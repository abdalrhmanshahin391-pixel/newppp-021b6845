import assert from "node:assert/strict";
import test from "node:test";
import type { Pt } from "./pen.ts";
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

test("her arms only fold the way arms do, and the flowers never cover her face", () => {
  const film = thanksFilm();
  const length = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let t = 0; t < THANKS; t += 0.02) {
    const { holding, free, turn } = film.arms(t);
    for (const { elbow, wrist } of [holding, free]) {
      // the elbow hangs under the shoulder and never goes into her side; no bone stretches or shrinks
      assert.ok(elbow[1] - 9 > 20 && elbow[0] >= 28, `elbow ${elbow} at ${t}`);
      assert.ok(Math.abs(length([28, 9], elbow) - length(elbow, wrist)) < 0.01, `bones at ${t}`);
    }
    // the hand with the flowers is out to the side of its elbow and above it
    const { elbow, wrist } = holding;
    assert.ok(wrist[0] - elbow[0] > 15 && wrist[1] < elbow[1], `hand ${wrist} at ${t}`);
    // the flower nearest to her: its edge stays outside her chin and cheeks
    const along = length(elbow, wrist),
      grip = wrist[0] + (10.1 * (wrist[0] - elbow[0])) / along,
      tip = (turn * Math.PI) / 180,
      near = grip - 75 * Math.sin(tip) - 27 * Math.cos(tip);
    assert.ok(near - 17 > 38, `flowers ${near - 17} from her middle at ${t}`);
  }
});
