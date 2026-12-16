import assert from "node:assert/strict";
import test from "node:test";
import { ALPHA_LEVELS, alphaLevel } from "./canvas-batch.ts";

test("marks are rounded to the nearest opacity level, close enough not to show", () => {
  assert.equal(alphaLevel(0), 0, "invisible marks are skipped");
  assert.equal(alphaLevel(0.009), 0);
  assert.equal(alphaLevel(Number.NaN), 0);
  assert.equal(alphaLevel(0.01), 1, "the faintest drawn mark still shows");
  assert.equal(alphaLevel(1), ALPHA_LEVELS);
  assert.equal(alphaLevel(1.4), ALPHA_LEVELS, "never above full opacity");
  for (let a = 0.05; a <= 1; a += 0.01) {
    const drawn = alphaLevel(a) / ALPHA_LEVELS;
    assert.ok(Math.abs(drawn - a) <= 0.5 / ALPHA_LEVELS + 1e-9, `opacity ${a.toFixed(2)}`);
  }
});
