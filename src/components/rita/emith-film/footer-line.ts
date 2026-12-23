// The site footer's blue line, once Emith is there to hold its end: in from the right edge of the
// page, one loop in the air where there is room for it, behind the big letters, and up through the
// opening of the U into the drawing she makes with it. All in the page's own pixels.
import { TAU, clamp, dist, f1, lerp, mix, smooth, through, type Pt } from "./pen.ts";
import { DOODLE_COUNT, ROOT, ROUND, lineEnd } from "./ledge.ts";

/** Where things are: the art's width, the letters' tops and size, and her drawing's place and scale. */
export type Place = {
  width: number;
  ground: number;
  em: number;
  /** The drawing's own (x, y) lands on (left + x * scale, top + y * scale). */
  left: number;
  top: number;
  scale: number;
  /** Where she ends on the right. */
  feet: number;
};

/** The resting line, from the U to the page's right edge, with the way along it. */
export function restingLine(p: Place): { pts: Pt[]; at: number[] } {
  const { ground: g, em, width } = p,
    root: Pt = [p.left + ROOT[0] * p.scale, p.top + ROOT[1] * p.scale],
    free = width - p.feet,
    // the loop needs open air beside her: none on a phone
    r = Math.min(free * 0.115, em * 0.27, (g - em * 0.46) / 3),
    run: Pt[] = [
      root,
      [root[0] + em * 0.03, g + em * 0.3],
      [root[0] + em * 0.42, g + em * 0.52],
      [root[0] + em * 1.05, g + em * 0.25],
      [root[0] + em * 1.8, g + em * 0.42],
    ];
  if (r > 16) {
    // the way a pen writes an l: on to the right, up, back over the top and down across itself
    const cx = p.feet + free * 0.5,
      cy = g - em * 0.16 - r * 1.75;
    run.push([lerp(root[0] + em * 1.8, cx, 0.62), g + em * 0.27]);
    for (let k = 1; k <= 11; k++) {
      const a = TAU * (k / 12 - 0.5),
        x = r * (0.36 * a - Math.sin(a));
      run.push([cx + x, cy - r * 1.22 * Math.cos(a) - x * 0.34]);
    }
    run.push([lerp(cx, width, 0.62), cy + r * 0.82], [width + 30, cy - r * 0.1]);
  } else {
    run.push([root[0] + em * 2.7, g + em * 0.4], [root[0] + em * 3.4, g + em * 0.1]);
    run.push([width + 30, g - em * 0.35]);
  }
  // even steps, so that a wave is as smooth in one place as in another
  const long = through(run, 24),
    step = clamp(width / 130, 5, 9),
    pts: Pt[] = [long[0]],
    at = [0];
  let past = 0,
    due = step;
  for (let i = 1; i < long.length; i++) {
    const d = dist(long[i], long[i - 1]);
    for (; past + d >= due; due += step) {
      pts.push(mix(long[i - 1], long[i], (due - past) / d));
      at.push(due);
    }
    past += d;
  }
  return { pts, at };
}

/** The whole line at a moment, as a path: at rest it only breathes; a tap of her pen runs along it. */
export function linePath(p: Place, rest: { pts: Pt[]; at: number[] }, t: number): string {
  const { pts, at } = rest,
    L = at[at.length - 1],
    { end, wave } = lineEnd(t),
    long = p.em * 0.62,
    // where the wave is now: it starts under the U and leaves past the page's edge
    head = -long + wave * (L + 2 * long),
    high = wave > 0 && wave < 1 ? p.em * 0.19 : 0,
    out: Pt[] = [];
  for (let i = pts.length - 1; i > 0; i--) {
    const a = pts[i - 1],
      b = pts[Math.min(i + 1, pts.length - 1)],
      l = dist(a, b) || 1,
      hold = smooth(at[i] / (p.em * 0.5)), // the end she holds stays where it is
      u = (at[i] - head) / long,
      push =
        hold *
        (high * Math.exp(-u * u * 1.7) * Math.cos(u * 3.8) +
          p.em * 0.012 * Math.sin((at[i] / p.em) * 2.1 - (t * TAU * 6) / (ROUND * DOODLE_COUNT)));
    out.push([pts[i][0] - ((b[1] - a[1]) / l) * push, pts[i][1] + ((b[0] - a[0]) / l) * push]);
  }
  for (const [x, y] of end) out.push([p.left + x * p.scale, p.top + y * p.scale]);
  // through the middles, bent at the points: no corners
  const n = out.length,
    P = ([x, y]: Pt) => f1(x) + " " + f1(y);
  let d = "M" + P(out[0]);
  for (let i = 1; i < n - 1; i++) d += "Q" + P(out[i]) + " " + P(mix(out[i], out[i + 1], 0.5));
  return d + "L" + P(out[n - 1]);
}
