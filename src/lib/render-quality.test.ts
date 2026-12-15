import assert from "node:assert/strict";
import test from "node:test";
import {
  basePixelRatio,
  budgetPixelRatio,
  canvasPixelRatio,
  frameDue,
  FramePacer,
  PACER,
  QUALITY_LEVELS,
  QUALITY_STEPS,
  SLOW_FRAME_MS,
} from "./render-quality.ts";

test("phones draw at 1.5 at most, tablets and computers at 2, never under 1", () => {
  assert.equal(basePixelRatio({ dpr: 2.625, coarse: true, shortSide: 412 }), 1.5, "a 3x phone");
  assert.equal(basePixelRatio({ dpr: 3, coarse: true, shortSide: 390 }), 1.5);
  assert.equal(basePixelRatio({ dpr: 2, coarse: true, shortSide: 820 }), 2, "an iPad");
  assert.equal(basePixelRatio({ dpr: 2, coarse: false, shortSide: 900 }), 2, "a laptop");
  assert.equal(basePixelRatio({ dpr: 1.25, coarse: true, shortSide: 360 }), 1.25);
  assert.equal(basePixelRatio({ dpr: 0.9, coarse: false, shortSide: 1080 }), 1);
  assert.equal(canvasPixelRatio(1.5, 0.65), 1, "never under 1");
  assert.equal(canvasPixelRatio(2, 0.8), 1.6);
});

const feed = (pacer: FramePacer, ms: number, n: number) => {
  let changed = 0;
  for (let i = 0; i < n; i++) if (pacer.sample(ms)) changed += 1;
  return changed;
};

test("dropped frames step the resolution down, one step at a time", () => {
  const pacer = new FramePacer();
  assert.equal(pacer.scale, 1);
  // A 60 Hz phone dropping every other frame: 16.7 ms and 33 ms frames mixed.
  let changes = 0;
  for (let i = 0; i < 240; i++) if (pacer.sample(i % 2 ? 34 : 16.7)) changes += 1;
  assert.ok(changes >= 1, "stepped down");
  assert.ok(pacer.scale < 1);
  assert.ok(pacer.scale >= QUALITY_STEPS.at(-1)!, "never below the last step");
});

test("a device that holds animations at 30 fps is not slow (iOS Low Power Mode)", () => {
  const pacer = new FramePacer();
  assert.equal(feed(pacer, 33.4, 600), 0);
  assert.equal(pacer.scale, 1);
  // 120 Hz and 60 Hz screens running smoothly stay at full resolution too.
  assert.equal(feed(new FramePacer(), 8.3, 900), 0);
  assert.equal(feed(new FramePacer(), 16.7, 600), 0);
});

test("once frames are smooth again for a while, the resolution steps back up", () => {
  const pacer = new FramePacer();
  for (let i = 0; i < 300; i++) pacer.sample(i % 2 ? 40 : 16.7);
  const low = pacer.scale;
  assert.ok(low < 1);
  // Smooth for less than the wait: stays down.
  feed(pacer, 16.7, Math.floor(PACER.upAfterMs / 16.7 / 2));
  assert.equal(pacer.scale, low, "not straight back up");
  feed(pacer, 16.7, 2000);
  assert.ok(pacer.scale > low, "back up after a smooth stretch");
});

test("gaps (a paused loop, a hidden tab) are not frames", () => {
  const pacer = new FramePacer();
  feed(pacer, 16.7, 100);
  assert.equal(pacer.sample(5000), false);
  assert.equal(pacer.sample(0), false);
  assert.equal(pacer.sample(Number.NaN), false);
  assert.equal(pacer.scale, 1);
});

test("the normal jitter of a 144 Hz or variable-rate screen is not slowness", () => {
  const pacer = new FramePacer();
  let changes = 0;
  // A 144 Hz screen with loops drawing every second or third vsync (13.9 / 20.8 ms).
  for (let i = 0; i < 1500; i++) if (pacer.sample(i % 3 ? 13.9 : 20.8)) changes += 1;
  assert.equal(changes, 0);
  assert.equal(pacer.scale, 1);
  // Raw 144 Hz frames with an occasional missed vsync.
  assert.equal(feed(new FramePacer(), 6.9, 400) + feed(new FramePacer(), 13.9, 200), 0);
});

test("loops draw at most about 60 times a second", () => {
  assert.equal(frameDue(1000, 0), true, "the first frame always draws");
  assert.equal(frameDue(1006.9, 1000), false, "a 144 Hz vsync later: skipped");
  assert.equal(frameDue(1008.3, 1000), false, "a 120 Hz vsync later: skipped");
  assert.equal(frameDue(1013.9, 1000), true, "two 144 Hz vsyncs later");
  assert.equal(frameDue(1016.7, 1000), true, "a 60 Hz frame always draws");
});

test("big canvases stay inside the pixel budget, small ones keep their ratio", () => {
  assert.equal(budgetPixelRatio(2, 800, 450), 2, "a laptop-sized card keeps 2x");
  const big = budgetPixelRatio(2, 1900, 1070);
  assert.ok(big < 2 && big > 1, "a 4K-wide card is drawn a little softer");
  assert.ok(1900 * big * 1070 * big <= 4_000_001);
  assert.equal(budgetPixelRatio(2, 5000, 5000), 1, "never under 1");
});

test("a slow computer at 100% goes straight to 30 drawings a second", () => {
  // Ratio 1 cannot go lower, so the resolution steps would change nothing.
  const pacer = new FramePacer(1);
  let changes = 0;
  for (let i = 0; i < 300; i++) if (pacer.sample(i % 2 ? 40 : 16.7)) changes += 1;
  assert.equal(changes, 0, "the canvas is never re-sized for nothing");
  assert.equal(pacer.frameMs, SLOW_FRAME_MS);
  assert.equal(frameDue(1016.7, 1000, pacer.frameMs), false, "a 60 Hz frame later: skipped");
  assert.equal(frameDue(1033.4, 1000, pacer.frameMs), true, "two 60 Hz frames later");
});

test("a high-resolution screen lowers the resolution first, the frame rate last", () => {
  const pacer = new FramePacer(2);
  const seen: [number, number][] = [];
  for (let i = 0; i < 2000; i++) {
    pacer.sample(i % 2 ? 40 : 16.7);
    const now: [number, number] = [pacer.scale, pacer.frameMs];
    if (!seen.some(([s, f]) => s === now[0] && f === now[1])) seen.push(now);
  }
  assert.deepEqual(
    seen,
    QUALITY_LEVELS.map((l) => [l.scale, l.frameMs]),
  );
});

test("starting low (drawing without the graphics card) can still step back up", () => {
  const pacer = new FramePacer(1);
  pacer.startLow();
  assert.equal(pacer.frameMs, SLOW_FRAME_MS);
  feed(pacer, 33.4, 600);
  assert.equal(pacer.frameMs, 0, "back to 60 once it keeps up");
});

test("a device on the edge waits longer each time before trying again", () => {
  const pacer = new FramePacer(1);
  const slow = () => {
    for (let i = 0; i < 300; i++) pacer.sample(i % 2 ? 40 : 16.7);
  };
  const smoothFor = (seconds: number) => feed(pacer, 33.4, Math.ceil((seconds * 1000) / 33.4));
  slow();
  assert.equal(pacer.frameMs, SLOW_FRAME_MS);
  // Smooth at 30 (once the slow frames have left the window): steps up after the usual wait.
  smoothFor(10);
  assert.equal(pacer.frameMs, 0);
  slow();
  assert.equal(pacer.frameMs, SLOW_FRAME_MS);
  // The same stretch is now not enough.
  smoothFor(10);
  assert.equal(pacer.frameMs, SLOW_FRAME_MS, "stays at 30 for longer");
  smoothFor(10);
  assert.equal(pacer.frameMs, 0);
});
