import assert from "node:assert/strict";
import test from "node:test";
import { CATCH, LET_GO, LEVELS, ROUND, summitFilm } from "./summit.ts";
import type { Layer } from "./pen.ts";

const film = summitFilm();
const points = (layers: Layer[]) =>
  layers.flatMap(({ d }) =>
    [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]),
  );
const drawn = (layers: Layer[]) => layers.map((l) => l.fill + l.o + l.d).join("|");

test("every moment is a picture with real numbers in it, inside her frame", () => {
  const [x, y, w, h] = film.box;
  for (let t = 0; t < ROUND; t += 0.05) {
    const layers = film.scene(t, Math.floor(t * 8.7) % 6);
    assert.ok(layers.length > 60);
    for (const layer of layers) {
      assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/, `at ${t}`);
      assert.ok(["ink", "bg", "blue", "white", "sky", "mist"].includes(layer.fill));
    }
    for (const [px, py] of points(layers))
      assert.ok(
        px > x - 6 && px < x + w + 6 && py > y - 6 && py < y + h + 6,
        `${px} ${py} at ${t}`,
      );
  }
});

test("a round ends where the next one begins", () => {
  assert.equal(drawn(film.scene(ROUND, 1)), drawn(film.scene(0, 1)));
});

test("nothing jumps from one picture to the next", () => {
  // The middle of everything drawn moves smoothly, the arm on its way to the hat included.
  const middle = (t: number) => {
    const p = points(film.scene(t, 1));
    return [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
  };
  let last = middle(0);
  for (let t = 1 / 30; t < ROUND; t += 1 / 30) {
    const now = middle(t);
    assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < 14, `at ${t}`);
    last = now;
  }
});

test("she comes in: first the ground, then the books, then her", () => {
  const top = (k: number) => Math.min(...points(film.scene(0, 1, k)).map(([, y]) => y));
  assert.equal(points(film.scene(0, 1, 0)).length, 0);
  assert.ok(top(0.45) > -40, "only books so far");
  assert.ok(top(0.95) < -380, "she stands");
  assert.equal(drawn(film.scene(0, 1, 1)), drawn(film.scene(0, 1)));
});

test("she catches her hat and lets it go; the levels are the library's own", () => {
  assert.ok(CATCH < LET_GO && LET_GO < ROUND);
  assert.deepEqual([...LEVELS], ["A1", "A2", "B1", "B2", "C1"]);
});
