import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FPS, INTRO, LOOP, layout, scene, type Figure } from "./desert.ts";

const figure = JSON.parse(
  readFileSync(
    new URL("../../../../public/media/library/desert-star.json", import.meta.url),
    "utf8",
  ),
) as Figure;

/** A context that draws nothing and fails on the first number that is not one. */
function paper() {
  let calls = 0;
  (globalThis as Record<string, unknown>).Path2D = class {
    constructor(d?: string) {
      assert.ok(!/NaN|Infinity/.test(d ?? ""), "a pen line with a broken number");
    }
    moveTo(...at: number[]) {
      assert.ok(at.every(Number.isFinite), "a shape with a broken number");
    }
    lineTo = this.moveTo;
    quadraticCurveTo = this.moveTo;
    arc = this.moveTo;
    closePath() {}
  };
  const make = (): HTMLCanvasElement => {
    const canvas = { width: 8, height: 8 } as HTMLCanvasElement;
    const context = new Proxy({} as Record<string, unknown>, {
      get(own, key: string) {
        if (key === "canvas") return canvas;
        if (key === "getTransform") return () => ({ a: 1, e: 0, f: 0 });
        if (key.startsWith("create")) return () => ({ addColorStop() {} });
        if (key in own) return own[key];
        return (...args: unknown[]) => {
          calls++;
          for (const v of args)
            if (typeof v === "number") assert.ok(Number.isFinite(v), `${key}(${args.join()})`);
        };
      },
      set(own, key: string, value) {
        if (typeof value === "number") assert.ok(Number.isFinite(value), `${key} = ${value}`);
        own[key] = value;
        return true;
      },
    });
    canvas.getContext = (() => context) as unknown as HTMLCanvasElement["getContext"];
    return canvas;
  };
  return { make, calls: () => calls };
}

test("his movement is one whole loop, and it closes without a jump", () => {
  assert.equal(figure.length, LOOP * FPS);
  const reach = figure.map(({ f }) => {
    const cloth = f.find(([colour]) => colour === "cloth");
    assert.ok(cloth, "every picture has his robe");
    let left = Infinity;
    for (const outline of cloth[1]) {
      let x = 0;
      for (let i = 0; i < outline.length; i += 2) left = Math.min(left, (x += outline[i]));
    }
    return left / 2;
  });
  reach.forEach((left, i) => {
    const next = reach[(i + 1) % reach.length];
    assert.ok(Math.abs(next - left) < 24, `picture ${i}: the robe jumps ${next - left}`);
  });
});

test("every moment on every screen is drawn with real numbers", () => {
  const { make, calls } = paper();
  const draw = scene(figure, make);
  const context = make().getContext("2d") as CanvasRenderingContext2D;
  for (const [w, art] of [
    [320, 340],
    [390, 400],
    [834, 470],
    [1280, 432],
    [2560, 500],
  ])
    for (let clock = 0; clock < INTRO + LOOP; clock += 0.37)
      draw(context, clock, layout(w, art * 1.5, art));
  assert.ok(calls() > 10_000);
});

test("he and his star stay on the screen, over the words, at every width", () => {
  for (let w = 320; w <= 2600; w += 20)
    for (const art of [340, 400, 500]) {
      const v = layout(w, art * 1.5, art);
      const [x, y] = v.star;
      assert.ok(v.x - 420 * v.s > 0, `${w}: the end of his robe`);
      assert.ok(x > v.x && x < w - 20, `${w}: the star is beside him and on the screen`);
      assert.ok(y > 40 && y < v.y - v.tall * 0.9, `${w}: the star is over his head`);
      assert.ok(v.y < art, `${w}: his feet are over the words`);
    }
});
