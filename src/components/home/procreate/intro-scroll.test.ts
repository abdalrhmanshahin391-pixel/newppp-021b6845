import assert from "node:assert/strict";
import test from "node:test";
import { cardScale, Glide, power2Out, power3Out, scrollProgress, SCROLL } from "./intro-scroll.ts";

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

test("the card starts at half size below the fold and is full size by the middle of the screen", () => {
  const vh = 1000;
  assert.equal(scrollProgress(1000, vh, false), 0);
  assert.equal(scrollProgress(1400, vh, false), 0);
  assert.equal(scrollProgress(500, vh, false), 1);
  assert.equal(scrollProgress(-200, vh, false), 1);
  assert.ok(close(scrollProgress(750, vh, false), 0.5));
  assert.equal(cardScale(0, false), SCROLL.desktop.from);
  assert.equal(cardScale(1, false), 1);
  // Eased: more than half the growth happens in the first half of the scroll.
  assert.ok(close(cardScale(0.5, false), 0.5 + 0.5 * 0.75));
});

test("on phones it starts at 92% and is full size once its top is 80% down the screen", () => {
  const vh = 800;
  assert.equal(cardScale(scrollProgress(800, vh, true), true), 0.92);
  assert.equal(scrollProgress(640, vh, true), 1);
  assert.equal(cardScale(1, true), 1);
});

test("the catch-up glides from where it is when the target moves mid-way", () => {
  const g = new Glide(0, SCROLL.catchUp, power3Out);
  g.set(1);
  for (let i = 0; i < 30; i += 1) g.step(1 / 60);
  const mid = g.value;
  assert.ok(mid > 0.5 && mid < 1, `half a second in: ${mid}`);
  g.set(0.2);
  g.step(1 / 600);
  assert.ok(Math.abs(g.value - mid) < 0.01, "no jump when it turns round");
  for (let i = 0; i < 70; i += 1) g.step(1 / 60);
  assert.ok(g.settled);
  assert.ok(close(g.value, 0.2));
  const pill = new Glide(10, 0.35, power2Out);
  pill.set(110);
  for (let i = 0; i < 21; i += 1) pill.step(1 / 60);
  assert.ok(close(pill.value, 110), "the cursor pill lands in 0.35s");
});
