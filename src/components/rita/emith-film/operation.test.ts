import assert from "node:assert/strict";
import test from "node:test";
import {
  CUT,
  DROP,
  MASK_DOWN,
  MASK_UP,
  PULL,
  ROUND,
  SEW,
  SEWN,
  TURN,
  TURNED,
  operationFilm,
} from "./operation.ts";
import type { Layer } from "./pen.ts";

const film = operationFilm();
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
      assert.ok(px > x && px < x + w && py > y && py < y + h, `${px} ${py} at ${t}`);
  }
});

test("a round ends where the next one begins", () => {
  assert.equal(drawn(film.scene(ROUND, 1)), drawn(film.scene(0, 1)));
  // and nothing jumps over the join
  const middle = (t: number) => {
    const p = points(film.scene(t, 1));
    return [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
  };
  const [a, b] = [middle(ROUND - 1 / 60), middle(1 / 60)];
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 3);
});

test("nothing jumps from one picture to the next", () => {
  const middle = (t: number) => {
    const p = points(film.scene(t, 1));
    return [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
  };
  let last = middle(0);
  for (let t = 1 / 30; t < ROUND; t += 1 / 30) {
    const now = middle(t);
    assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < 9, `at ${t}`);
    last = now;
  }
});

test("she draws herself in and is whole at the end of it", () => {
  assert.ok(points(film.scene(0, 1, 0.001)).length < 60);
  assert.equal(drawn(film.scene(0, 1, 1)), drawn(film.scene(0, 1)));
});

test("the story keeps its order: out with the knot, stitch, cut, mask down, mask up, next page", () => {
  const order = [PULL, DROP, SEW, SEWN, CUT, MASK_DOWN, MASK_UP, TURN, TURNED, ROUND];
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    order,
  );
  assert.ok(film.still > MASK_DOWN && film.still < MASK_UP, "the still picture shows her smile");
});
