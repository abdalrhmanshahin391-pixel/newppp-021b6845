import assert from "node:assert/strict";
import test from "node:test";
import { linePath, restingLine, type Place } from "./footer-line.ts";
import { DOODLE_COUNT, FEET, GROUND, ROOT, ROUND, ledgeFilm, lineEnd } from "./ledge.ts";

const film = ledgeFilm();
const numbers = (d: string): [number, number][] =>
  [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]);

test("every moment is a picture with real numbers in it, and nothing of her is cut", () => {
  const [x0, y0, , h] = film.box;
  for (let t = 0; t < film.T; t += 0.1) {
    const layers = film.scene(t, 1);
    assert.ok(layers.length > 40);
    for (const layer of layers) {
      assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/);
      assert.ok(["ink", "bg", "blue", "white"].includes(layer.fill));
      for (const [x, y] of numbers(layer.d)) {
        assert.ok(x > x0 && x < FEET, `x ${x} at ${t}`);
        assert.ok(y > y0 && y < y0 + h, `y ${y} at ${t}`);
      }
    }
  }
});

test("the loop ends where it began", () => {
  assert.equal(film.T, ROUND * DOODLE_COUNT);
  assert.deepEqual(film.scene(film.T, 1), film.scene(0, 1));
  assert.deepEqual(lineEnd(film.T), lineEnd(0));
});

test("she never jumps: no line moves far in a sixtieth of a second", () => {
  // Not the blue: the blush on her cheeks fades in by itself.
  const first = (t: number) =>
    film
      .scene(t, 0)
      .filter((l) => l.fill !== "blue")
      .map((l) => numbers(l.d)[0]);
  let last = first(0);
  for (let t = 1 / 60; t < film.T; t += 1 / 60) {
    const now = first(t);
    // Eyes change shape when she blinks or laughs, so each line is held against its nearest one.
    for (const p of now)
      if (p) {
        const far = Math.min(...last.map((q) => (q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 1e9)));
        assert.ok(far < 30, `a line at ${p} moved ${far.toFixed(1)} at ${t.toFixed(2)}`);
      }
    last = now;
  }
});

/** The page's own sizes (styles.css, .uz-footer-art). */
function place(width: number): Place {
  const em = Math.min(290, Math.max(68, width * 0.194)),
    art = Math.min(width - 24, 240 + width * 0.32, 760),
    scale = art / film.box[2],
    left = width / 2 - em * 1.861 - art * 0.1005 - film.box[0] * scale,
    ground = art * 0.397 + 8 - em * 0.17 + em * 0.17;
  return {
    width,
    em,
    scale,
    left,
    ground,
    top: ground - GROUND * scale,
    feet: left + FEET * scale,
  };
}

test("the line is one line: from the page's edge to the pen, smooth at every width", () => {
  for (const width of [320, 390, 768, 1194, 1440, 1920]) {
    const p = place(width),
      rest = restingLine(p);
    for (let t = 0; t < film.T; t += 0.25) {
      const pts = numbers(linePath(p, rest, t));
      assert.ok(pts[0][0] >= width, "it comes in from past the edge");
      const { end } = lineEnd(t),
        tip = end[end.length - 1],
        last = pts[pts.length - 1];
      assert.ok(Math.abs(last[0] - (p.left + tip[0] * p.scale)) < 0.2);
      assert.ok(Math.abs(last[1] - (p.top + tip[1] * p.scale)) < 0.2);
      for (let i = 1; i < pts.length; i++)
        assert.ok(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 40);
      for (const [, y] of pts) assert.ok(y > 0 && y < p.ground + p.em * 0.7, `${y} at ${width}`);
    }
    // It leaves the letters through the U's opening, and she fits on the page.
    assert.ok(Math.abs(p.left + ROOT[0] * p.scale - (width / 2 - p.em * 1.861)) < 1);
    assert.ok(p.feet < width - 2, `her feet at ${width}`);
  }
});
