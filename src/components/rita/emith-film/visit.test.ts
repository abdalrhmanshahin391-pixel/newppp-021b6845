import assert from "node:assert/strict";
import test from "node:test";
import {
  ANSWERS,
  HELLOS,
  HOME,
  LAND,
  LAUNCH,
  LEAVE,
  SAYS,
  TALL,
  VISIT,
  ground,
  press,
  room,
  visitFilm,
  voice,
  type Cube,
} from "./visit.ts";

// The cube from her place in the line, in her units: laptop and phone.
const CUBES: Cube[] = [
  { seat: [190, 960], left: -180, top: 957 },
  { seat: [175, 1010], left: -150, top: 1007 },
];

test("every moment of all three hellos is a picture with real numbers in it", () => {
  const film = visitFilm(1.3);
  for (const cube of CUBES)
    for (let t = 0; t < VISIT * HELLOS.length; t += 0.15) {
      const layers = film.scene(t, cube, 1);
      assert.ok(layers.length > 15);
      for (const layer of layers) {
        assert.doesNotMatch(layer.d, /NaN|Infinity|undefined/, `at ${t}`);
        assert.ok(["ink", "bg", "blue", "white"].includes(layer.fill));
      }
    }
  for (let k = 0; k <= 1; k += 0.05)
    for (const layer of film.scene(0, CUBES[0], 1, k)) assert.doesNotMatch(layer.d, /NaN|Infinity/);
});

test("a visit ends where the next one begins, with the next language", () => {
  const film = visitFilm();
  const [cube] = CUBES;
  assert.deepEqual(film.scene(VISIT, cube, 1), film.scene(0, cube, 1));
  const said = [0, 1, 2, 3].map((turn) =>
    JSON.stringify(film.scene(turn * VISIT + SAYS[1], cube, 1)),
  );
  assert.equal(new Set(said.slice(0, 3)).size, 3);
  assert.equal(said[3], said[0]);
});

test("she stands in the line, lands on the cube, and is back in the line", () => {
  for (const { seat } of CUBES) {
    assert.deepEqual(ground(0, seat), [0, 0]);
    assert.deepEqual(ground(LAND, seat), seat);
    assert.deepEqual(ground(LAUNCH - 0.01, seat), seat);
    assert.deepEqual(ground(HOME, seat), [0, 0]);
    // no jump in the way she moves
    for (let t = LEAVE - 0.1; t < HOME + 0.1; t += 0.004) {
      const [x, y] = ground(t, seat),
        [u, v] = ground(t + 0.004, seat);
      assert.ok(Math.hypot(u - x, v - y) < 30, `at ${t}`);
    }
  }
});

test("the words stand apart whenever some of her is between them", () => {
  for (const { seat } of CUBES)
    for (let t = 0; t < VISIT; t += 0.02) {
      const [x, y] = ground(t, seat);
      // her head and shoulders pass the letters while her shoes are this far under the line
      if (y < TALL * 0.5) assert.ok(room(t) > 0.72, `closing on her at ${t}: ${room(t)}`);
      if (y < TALL * 0.7) assert.ok(Math.abs(x) < 25, `beside her gap at ${t}: ${x}`);
      assert.ok(room(t) > -0.05 && room(t) < 1.6);
    }
  assert.ok(room((SAYS[0] + ANSWERS[1]) / 2) < 0.05, "closed up while she is away");
});

test("the cube feels her land and hears her, and rests when she is gone", () => {
  let most = 0;
  for (let t = LAND; t < LAND + 0.5; t += 0.01) most = Math.max(most, press(t));
  assert.ok(most > 0.4);
  for (let t = 0; t < LEAVE; t += 0.05) assert.ok(Math.abs(press(t)) < 0.02);
  for (let t = 0; t < VISIT; t += 0.05) {
    assert.ok(voice(t) >= 0 && voice(t) <= 1.001);
    if (t < SAYS[0] || t > SAYS[0] + 1) assert.equal(voice(t), 0);
  }
});
