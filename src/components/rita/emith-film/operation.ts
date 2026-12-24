// Emith on the About page: a surgeon in blue scrubs, cap, mask and gloves, whole and standing, with a
// hard book open on her table. She takes a knot out of the page with tweezers, drops it in the dish,
// stitches the page with blue thread, and the line on the monitor calms down. Then she pulls her mask
// down, smiles, and the next page turns over. No people are operated on and nothing bleeds.
// Everything is worked out for a moment t, in her own units, from the floor she stands on.
import { head, headAt, type Pose } from "./head.ts";
import { finger, sleeve } from "./limbs.ts";
import {
  RAD,
  TAU,
  bump,
  clamp,
  disc,
  dist,
  lerp,
  mix,
  rot,
  sheet,
  smooth,
  span,
  star,
  through,
  trace,
  type Fill,
  type Film,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { spring, track, type Key } from "./time.ts";

/** Seconds of one round, and its moments. */
export const ROUND = 17;
/** The knot leaves the page, and lands in the dish. */
export const PULL = 3.05,
  DROP = 4.45;
/** The first stitch, the last one, and when the thread is cut. */
export const SEW = 5.7,
  SEWN = 10.1,
  CUT = 10.75;
/** Her mask is down between these. */
export const MASK_DOWN = 11.95,
  MASK_UP = 14.65;
/** The stitched page turns over and the next one is there. */
export const TURN = 15.05,
  TURNED = 15.95;
export const STITCHES = 6;

const HEAD = 0.6,
  HIP = -150,
  NECK = -236;

/** Fewer points where a line runs straight on: the same picture at less work. */
function thin(pts: Pt[], gap: number): Pt[] {
  const o: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = o[o.length - 1],
      b = pts[i],
      c = pts[i + 1],
      l = dist(a, b);
    const turn = Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
    if (l > gap || turn > 0.3 * l * dist(b, c)) o.push(b);
  }
  o.push(pts[pts.length - 1]);
  return o;
}
function lightSheet(seed: number, intro: number): Sheet {
  const S = sheet(seed, intro, 0.55),
    { line, mask } = S;
  S.line = (pts, ...rest) => line.call(S, thin(pts, 5.5), ...rest);
  S.mask = (pts, ...rest) => mask.call(S, thin(pts, 3), ...rest);
  return S;
}
/** The joint between two bones; side (-1 to 1) says which way it bends, 0 is straight at you. */
function joint(P: Pt, W: Pt, l1: number, l2: number, side: number): { E: Pt; W: Pt } {
  const far = dist(P, W) || 1,
    d = clamp(far, Math.abs(l1 - l2) + 6, l1 + l2 - 0.5),
    end = far > d ? mix(P, W, d / far) : W,
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - a * a)),
    u: Pt = [(end[0] - P[0]) / d, (end[1] - P[1]) / d];
  return { E: [P[0] + u[0] * a - u[1] * h * side, P[1] + u[1] * a + u[0] * h * side], W: end };
}
/** A closed ring round a run of points, each with its own radius. */
function tube(mid: Pt[], r: number[]): { left: Pt[]; right: Pt[]; ring: Pt[] } {
  const a: Pt[] = [],
    b: Pt[] = [];
  mid.forEach((p, i) => {
    const q = mid[Math.max(0, i - 1)],
      s = mid[Math.min(mid.length - 1, i + 1)],
      l = dist(q, s) || 1,
      n: Pt = [(s[1] - q[1]) / l, -(s[0] - q[0]) / l];
    a.push([p[0] + n[0] * r[i], p[1] + n[1] * r[i]]);
    b.push([p[0] - n[0] * r[i], p[1] - n[1] * r[i]]);
  });
  const left = through(a, 6),
    right = through(b, 6);
  return { left, right, ring: [...left, ...right.slice().reverse()] };
}
/** Her elbow hangs down and out when the hand is up, and points up and out when it works below. */
function elbow(P: Pt, W: Pt, s: number) {
  const way = Math.atan2(W[1] - P[1], (W[0] - P[0]) * s) / RAD, // 0 out to the side, 90 down, -90 up
    turn = way < -135 ? 1 : 1 - 2 * smooth((way - 2) / 36);
  return joint(P, W, 48, 47, s * (turn < 0 ? turn * 0.82 : turn));
}
const run = (f: (k: number) => Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n));

/* ---------- the table and the book on it ---------- */
const TOP = { x0: -148, x1: 172, back: -139, front: -112, h: 11 };
/** Half the book's width, and where its fold is. */
const WIDE = 82,
  FOLD: Pt = [-8, -116];
/** A point of the open pages: u -1..1 from edge to edge over the fold, v 0 near .. 1 far. */
const page = (u: number, v: number, sink = 0): Pt => {
  const a = Math.abs(u),
    rise = 13 * Math.sin(Math.min(1, a * 1.12) * Math.PI) * (1 - a * 0.4) + 2.5 * a;
  return [
    FOLD[0] + u * lerp(WIDE, WIDE - 9, v),
    FOLD[1] + lerp(0, -37, v) - rise + sink * (0.5 + 0.5 * a),
  ];
};
/** Where the page is torn, from the fold side to the edge. */
const TEAR: [number, number] = [0.24, 0.86];
const tearAt = (k: number): Pt => {
  const p = page(lerp(TEAR[0], TEAR[1], k), 0.48);
  return [p[0], p[1] + 1.6 * Math.sin(k * 9 + 0.6)];
};
/** The dish at the end of the table. */
const DISH: Pt = [134, -130];

function table(S: Sheet, o: number) {
  const { x0, x1, back, front, h } = TOP;
  // two legs, a shelf bar and wheels: her own legs stay in sight between them
  S.id = 300;
  for (const x of [x0 + 20, x1 - 20]) {
    const leg: Pt[] = [
      [x - 4, front + h],
      [x - 4, -13],
      [x + 4, -13],
      [x + 4, front + h],
    ];
    S.mask(leg, o);
    S.line([leg[0], [x - 4, -60], leg[1]], 3.2, o, "ink", 0, 1, 0.9);
    S.line([leg[3], [x + 4, -60], leg[2]], 3.2, o, "ink", 0, 1, 0.9);
    const wheel = disc(x, -7, 6.6, 6.6, 0, 20);
    S.mask(wheel, o);
    S.line([...wheel, wheel[0], wheel[1]], 3.2, o + 0.02, "ink", 0, 1, 0.95);
    S.fill(disc(x, -7, 1.9, 1.9, 0, 10), "blue", o + 0.04);
  }
  const bar = tube(
    [
      [x0 + 24, -34],
      [12, -34],
      [x1 - 24, -34],
    ],
    [3, 3, 3],
  );
  S.mask(bar.ring, o);
  S.line(bar.left, 2.8, o, "ink", 0, 1, 0.9);
  S.line(bar.right, 2.8, o, "ink", 0, 1, 0.9);
  // the top, seen a little from above, under a light blue cloth with a short fall in front
  const top: Pt[] = [
    [x0 + 14, back],
    [x1 - 14, back],
    [x1, front],
    [x0, front],
  ];
  const fall: Pt[] = [
    [x1, front],
    ...through(
      [
        [x1 + 1, front + h],
        [x1 - 46, front + h + 3],
        [x1 - 98, front + h - 0.5],
        [12, front + h + 3.5],
        [x0 + 98, front + h],
        [x0 + 44, front + h + 3],
        [x0 - 1, front + h],
      ] as Pt[],
      5,
    ),
    [x0, front],
  ];
  S.mask([top[0], top[1], ...fall], o, "bg");
  S.mask([top[0], top[1], ...fall], o, "mist");
  S.line([top[3], top[0]], 3.4, o + 0.02, "ink", 0, 1, 0.95);
  S.line([top[0], [12, back], top[1]], 3.4, o + 0.02, "ink", 0, 1, 0.95);
  S.line([top[1], top[2]], 3.4, o + 0.02, "ink", 0, 1, 0.95);
  S.line([top[3], [12, front], top[2]], 2.4, o + 0.04, "ink", 0, 1, 0.95);
  S.line(fall, 3.6, o + 0.04, "ink", 0, 1, 0.95);
}

/** The next page is torn too; `part` is how much of it a turning leaf still covers (1 all, 0 none). */
function book(S: Sheet, t: number, front: number, shut: number, turn: number, o: number) {
  const row = (v: number, sink = 0, a = -1, b = 1) =>
    run((k) => page(lerp(a, b, k), v, sink), Math.max(6, Math.round(30 * (b - a) * 0.5)));
  S.id = 360;
  const lid: Pt[] = [
    ...run((k) => {
      const u = lerp(-1.06, 1.06, k);
      return [FOLD[0] + u * WIDE, FOLD[1] + 9 + 1.5 * (1 - Math.abs(u))];
    }, 16),
    [FOLD[0] + WIDE * 0.95, FOLD[1] - 38],
    [FOLD[0] - WIDE * 0.95, FOLD[1] - 38],
  ];
  S.mask(lid, o, "blue");
  S.line([...lid, lid[0]], 3.4, o, "ink", 0, 1, 0.95);
  S.mask([...row(1), ...row(0, 8).reverse()], o + 0.02);
  S.line(row(0, 8), 2.2, o + 0.04);
  S.line(row(0, 4), 1.5, o + 0.04);
  S.line(row(0), 2.8, o + 0.04);
  S.line(row(1), 2.8, o + 0.04);
  for (const s of [-1, 1])
    S.line([page(s, 0, 8), page(s, 0), page(s, 0.5), page(s, 1)], 2.8, o + 0.04);
  S.line([page(0, 0, 6), page(0, 0.5), page(0, 1)], 2.2, o + 0.05);
  const words = (s: number, rows: [number, number, number, Fill][]) => {
    for (const [v, a, b, fill] of rows)
      S.line(row(v, 0, Math.min(s * a, s * b), Math.max(s * a, s * b)), 1.8, o + 0.06, fill);
  };
  words(-1, [
    [0.2, 0.2, 0.86, "mist"],
    [0.4, 0.2, 0.8, "blue"],
    [0.6, 0.2, 0.86, "mist"],
    [0.8, 0.2, 0.62, "mist"],
  ]);
  words(1, [
    [0.17, 0.2, 0.86, "mist"],
    [0.82, 0.2, 0.8, "mist"],
  ]);

  // the tear: open where no stitch has reached it yet
  const wound = (sewn: number, tight: number) => {
    const open = (k: number) =>
      Math.sin(clamp(k) * Math.PI) ** 0.7 * 5.6 * smooth((k - sewn) / 0.22 + 0.35) * (1 - tight);
    const hi = run((k) => {
        const p = tearAt(k);
        return [p[0], p[1] - open(k) - 0.4];
      }, 22),
      lo = run((k) => {
        const p = tearAt(k);
        return [p[0], p[1] + open(k) * 0.8 + 0.4];
      }, 22);
    S.mask([...hi, ...lo.reverse()], o + 0.08, "ink");
    S.line(
      run((k) => tearAt(k), 18),
      1.7,
      o + 0.08,
    );
  };
  const seam = (n: number) => {
    // each finished stitch is a small cross
    for (let i = 0; i < STITCHES; i++) {
      const k = clamp(n - i);
      if (k < 0.55) continue;
      const g = smooth((k - 0.55) / 0.45),
        [x, y] = tearAt((i + 0.5) / STITCHES);
      S.line([[x - 3.6, y - 6 * g] as Pt, [x, y], [x + 3.6, y + 6 * g]], 2.7, 0, "blue", 0, 1, 0.9);
      if (g > 0.4)
        S.line(
          [[x + 3.6, y - 6 * g] as Pt, [x, y], [x - 3.6, y + 6 * g]],
          2.7,
          0,
          "blue",
          0,
          1,
          0.9,
        );
    }
  };
  S.id = 420;
  if (turn <= 0) {
    wound(front, shut);
    seam(front * STITCHES);
    return;
  }
  // the stitched leaf goes over to the left; under it the next page waits, torn as well
  wound(0, 0);
  knotAt(S, tearAt(0.5), 1, 0);
  if (turn >= 1) return;
  S.id = 470;
  const g = smooth(turn) * Math.PI,
    leaf = (v: number): Pt[] =>
      run((k) => {
        const bend = 0.55 * Math.sin(turn * Math.PI) * k * (1 - 0.35 * k),
          a = g - bend,
          flat = page(Math.cos(g) >= 0 ? k : -k, v),
          up = Math.sin(clamp(turn) * Math.PI);
        const lift: Pt = [
          FOLD[0] + Math.cos(a) * k * lerp(WIDE, WIDE - 9, v),
          FOLD[1] + lerp(0, -37, v) - Math.sin(a) * k * 72 - 4 * k,
        ];
        return mix(flat, lift, smooth(up * 1.6));
      }, 14);
  const near = leaf(0),
    far = leaf(1);
  S.mask([...near, ...far.slice().reverse()], 0);
  S.line(near, 2.6, 0);
  S.line(far, 2.6, 0);
  S.line([near[near.length - 1], far[far.length - 1]], 2.6, 0);
  for (const v of [0.25, 0.5, 0.75]) S.line(leaf(v).slice(3, 13), 1.6, 0, "mist");
}

/* ---------- the knot: a scribble nobody can read ---------- */
const KNOT: Pt[] = run((k) => {
  const a = k * TAU;
  return [
    9 * Math.sin(3 * a + 0.4) + 3.5 * Math.cos(5 * a),
    6.6 * Math.sin(4 * a + 1.1) + 2.8 * Math.cos(7 * a + 0.6),
  ];
}, 90);
function knotAt(S: Sheet, [x, y]: Pt, size: number, turn: number, squash = 1, o = 0) {
  if (size < 0.05) return;
  S.id = 520;
  S.line(
    KNOT.map(([u, v]): Pt => {
      const [a, b] = rot(u * size, v * size * squash, turn);
      return [x + a, y + b];
    }),
    2,
    o,
    "ink",
    0,
    1,
    0.9,
  );
}

/* ---------- the lamp, the drip and the monitor ---------- */
function lamp(S: Sheet, sway: number, o: number) {
  const c: Pt = [-112 + sway, -428],
    a = 0.42,
    P = (x: number, y: number): Pt => {
      const [u, v] = rot(x, y, -a);
      return [c[0] + u, c[1] + v];
    };
  // its light on the table
  if (S.on(o + 0.3) > 0.02)
    S.add(
      "M" +
        [P(-35, 14), P(35, 14), [92, -134], [-86, -134]]
          .map((p) => (p as Pt).map((v) => Math.round(v * 10) / 10).join(" "))
          .join("L") +
        "Z",
      "sky",
      0.16 * S.on(o + 0.3),
      true,
    );
  S.id = 30;
  const arm: Pt[] = through([[-206, -474], [-176, -470], [-140, -462], P(-3, -20)] as Pt[], 6);
  S.line(arm, 5, o, "ink", 0, 1, 0.9);
  const shade = through(
    [P(-44, 10), P(-40, -6), P(-20, -18), P(0, -21), P(20, -18), P(40, -6), P(44, 10)],
    6,
  );
  S.mask(shade, o);
  S.line(shade, 4, o, "ink", 0, 1, 0.95);
  const rim = disc(...P(0, 10), 44, 8, -a, 30);
  S.mask(rim, o + 0.02, "sky");
  S.line([...rim, rim[0], rim[1]], 3.6, o + 0.02, "ink", 0, 1, 0.95);
  for (const x of [-22, 0, 22]) S.fill(disc(...P(x, 10.5), 6, 3.2, -a, 14), "white", o + 0.05);
}

function drip(S: Sheet, t: number, o: number) {
  const x = -196;
  S.id = 60;
  S.line([[x, -14] as Pt, [x, -130], [x, -250], [x, -368]], 3.6, o, "ink", 0, 1, 0.95);
  S.line(
    through(
      [
        [x, -366],
        [x + 1, -376],
        [x + 12, -378],
        [x + 17, -368],
      ] as Pt[],
      5,
    ),
    3.4,
    o,
  );
  S.line([[x - 20, -4] as Pt, [x, -15], [x + 20, -4]], 3.6, o);
  for (const s of [-1, 1]) S.fill(disc(x + s * 21, -3.4, 3.6, 3.6, 0, 12), "ink", o);
  const bag = trace(
    "M-14 -362 C-14 -367 14 -367 14 -362 L15.5 -314 C15.5 -304 8 -302 3 -298 L-3 -298 C-8 -302 -15.5 -304 -15.5 -314 L-14 -362",
  ).map(([p, q]): Pt => [x + 17 + p, q]);
  S.mask(bag, o + 0.02);
  // blue ink in it: a small wave on top
  const level = (k: number) => -340 + 1.6 * Math.sin(k * 5 + (t * TAU * 8) / ROUND);
  S.mask(
    [
      ...run((k) => [x + 17 + lerp(-14.2, 14.4, k), level(k)], 10),
      ...trace("M15 -314 C15 -304 8 -302.6 3 -299 L-3 -299 C-8 -302.6 -15 -304 -15 -314", 4).map(
        ([p, q]): Pt => [x + 17 + p, q],
      ),
    ],
    o + 0.06,
    "blue",
  );
  S.line(bag, 3.4, o + 0.03, "ink", 0, 1, 0.95);
  for (const y of [-353, -347])
    S.line([[x + 9, y] as Pt, [x + 17, y], [x + 24, y]], 1.6, o + 0.05, "mist");
  // the tube to the book, with drops on their way
  const tubeLine = through(
    [
      [x + 17, -298],
      [x + 18, -262],
      [x + 34, -206],
      [x + 62, -158],
      [x + 88, -132],
      [FOLD[0] - WIDE + 1, FOLD[1] - 9],
    ] as Pt[],
    10,
  );
  S.line(tubeLine, 2.4, o + 0.06, "ink", 0, 1, 0.9);
  if (S.on(o + 0.4) > 0.9)
    for (let i = 0; i < 4; i++) {
      const k = (((t * 6) / ROUND + i / 4) % 1) * (tubeLine.length - 1),
        n = Math.min(tubeLine.length - 2, Math.floor(k)),
        [px, py] = mix(tubeLine[n], tubeLine[n + 1], k - n);
      S.fill(disc(px, py, 2.7, 2.7, 0, 10), "blue");
    }
}

/** One heartbeat of a page: a small step, the peak, a dip. */
const beat = (x: number) => {
  const u = x - Math.floor(x),
    hill = (a: number, w: number) => Math.exp(-(((u - a) / w) ** 2));
  return (
    0.16 * hill(0.24, 0.05) -
    0.2 * hill(0.37, 0.018) +
    hill(0.42, 0.024) -
    0.34 * hill(0.475, 0.024) +
    0.2 * hill(0.66, 0.06)
  );
};
function monitor(S: Sheet, t: number, calm: number, o: number) {
  const x = 208,
    L = 168,
    R = 250,
    T = -338,
    B = -276;
  S.id = 120;
  S.line([[x, -14] as Pt, [x, -100], [x, -190], [x, B]], 3.6, o, "ink", 0, 1, 0.95);
  S.line([[x - 22, -4] as Pt, [x, -15], [x + 22, -4]], 3.6, o);
  for (const s of [-1, 1]) S.fill(disc(x + s * 23, -3.4, 3.6, 3.6, 0, 12), "ink", o);
  const box = trace(
    `M${L + 7} ${T} L${R - 7} ${T} C${R} ${T} ${R} ${T} ${R} ${T + 7} L${R} ${B - 7} C${R} ${B} ${R} ${B} ${R - 7} ${B} L${L + 7} ${B} C${L} ${B} ${L} ${B} ${L} ${B - 7} L${L} ${T + 7} C${L} ${T} ${L} ${T} ${L + 7} ${T}`,
    9,
  );
  S.mask(box, o + 0.02);
  S.line(box, 4, o + 0.02, "ink", 0, 1, 0.95);
  // the line: jagged while the page is torn, an even beat once it is whole
  const line = run((k) => {
    const w = k * 2.6 + (t * 14) / ROUND,
      rough =
        0.34 * Math.sin(w * TAU * 1) * Math.sin(k * 23 + (t * TAU * 9) / ROUND) +
        0.42 * beat(w * 2) * Math.sin((t * TAU * 5) / ROUND + k * 4);
    return [lerp(L + 8, R - 8, k), -300 - 20 * lerp(rough, beat(w), calm)];
  }, 74);
  if (S.on(o + 0.2) > 0.02) S.line(line, 2.7, o + 0.2, "blue", 0, 1, 0.9);
  // a small heart that beats with it
  const p = 1 + 0.2 * calm * Math.max(0, beat((t * 14) / ROUND + 0.42 - 0.02)),
    r = 5.4 * p * (0.75 + 0.25 * calm);
  if (S.on(o + 0.25) > 0.5)
    S.fill(
      HEART.map(([u, v]): Pt => [R - 15 + u * r, T + 13 + v * r]),
      calm > 0.5 ? "blue" : "mist",
      0,
    );
}
const HEART = trace(
  "M0 1 C-0.5 0.55 -1.15 0.1 -1.1 -0.45 C-1.05 -1 -0.3 -1.1 0 -0.5 C0.3 -1.1 1.05 -1 1.1 -0.45 C1.15 0.1 0.5 0.55 0 1",
  0.22,
);

/* ---------- a gloved hand ---------- */
type Hand = {
  /** The wrist and where the fingers point, in degrees. */
  W: Pt;
  g: number;
  /** 1 or -1: the side her thumb is on. */
  s: number;
  /** How far the fingers spread, how much they curl, and the thumb's own angle and curl. */
  fan: number;
  curl: number;
  thumb: number;
  tuck: number;
  /** 1: the fingers are rolled into a fist, seen from the front. */
  fist?: number;
};
const handPoint = (h: Hand) => {
  const a = h.g * RAD;
  return ([x, y]: Pt): Pt => {
    const [u, v] = rot(x, y * h.s, a);
    return [h.W[0] + u, h.W[1] + v];
  };
};
function hand(S: Sheet, h: Hand, o: number) {
  const M = handPoint(h);
  const fist = h.fist || 0;
  const digits = [-6.8, -2.4, 2.4, 6.6].map((y, i) =>
    finger(
      12 - Math.abs(i - 1.5) * 0.8 - 3 * fist,
      y,
      [14, 16.5, 16, 13][i] * lerp(1, 0.72, fist),
      lerp(4, 4.4, fist),
      (i - 1.5) * h.fan,
      h.curl * (1 + 0.08 * i),
      lerp(0.84, 1, fist),
    ),
  );
  const palm = through(
    [
      [-3, -8],
      [6, -10],
      [14, -9],
      [17, 0],
      [14, 9],
      [6, 9.6],
      [-3, 8],
    ] as Pt[],
    5,
  );
  for (const f of digits.reverse()) {
    S.mask(f.line.map(M), o, "sky");
    S.line(f.line.map(M), 2.9, o);
  }
  S.mask(palm.map(M), o, "sky");
  S.line(palm.slice(0, 11).map(M), 3.1, o);
  S.line(palm.slice(-11).map(M), 3.1, o);
  if (fist > 0.6) for (const f of digits) S.line(f.line.slice(0, 4).map(M), 2.2, o);
  const th = finger(3, -7.5, 17, 4.3, h.thumb, h.tuck);
  S.mask(th.line.map(M), o, "sky");
  S.line(th.line.map(M), 2.9, o);
}

/* ---------- her cap and mask ---------- */
const CAP = trace(
  "M108 168 C104 128 122 96 160 88 C206 78 252 96 268 136 C272 148 273 158 272 170 C238 146 214 138 190 138 C160 138 132 148 108 168",
);
const CAP_BUN = trace(
  "M118 126 C92 118 86 84 112 68 C138 54 172 72 166 102 C163 118 150 128 118 126",
);
const CAP_BAND = trace("M106 170 C132 149 160 140 190 140 C216 140 240 148 274 171");
const DOTS: [number, number][] = [
  [134, 128],
  [162, 110],
  [194, 118],
  [226, 108],
  [250, 134],
  [206, 94],
  [176, 92],
];
function cap(S: Sheet, f: Pose, th: number, o: number) {
  const at = headAt(f),
    bun = f.bun || [0, 0, 0],
    soft = (p: Pt): Pt => {
      const [u, v] = rot(p[0] - 146, p[1] - 128, bun[2] * RAD);
      return at(-0.6)([146 + u + bun[0] * 0.6, 128 + v]);
    };
  S.id = 640;
  S.mask(CAP_BUN.map(soft), o, "blue");
  S.line(CAP_BUN.map(soft), 4.4 * th, o);
  const front = at(0.25);
  S.mask(CAP.map(front), o + 0.02, "blue");
  S.line(CAP.map(front), 4.6 * th, o + 0.02, "ink", 0, 1, 0.95);
  S.line(CAP_BAND.map(at(0.35)), 5.4 * th, o + 0.04, "ink", 0, 1, 0.9);
  for (const [x, y] of DOTS) S.fill(disc(...front([x, y]), 2.5, 2.5, 0, 10), "white", o + 0.08);
  S.fill(disc(...soft([122, 96]), 2.4, 2.4, 0, 10), "white", o + 0.08);
  S.fill(disc(...soft([142, 80]), 2.4, 2.4, 0, 10), "white", o + 0.08);
}
/** down 0: over her nose and mouth; 1: under her chin. */
function mask(S: Sheet, f: Pose, down: number, th: number, o: number) {
  const face = headAt(f)(1.05),
    ear = headAt(f)(0.1),
    fold = (up: Pt[], low: Pt[]): Pt[] => up.map((p, i) => mix(p, low[i], down));
  const top = fold(
      [
        [142, 245],
        [168, 240],
        [193, 233],
        [218, 240],
        [244, 245],
      ],
      [
        [150, 283],
        [172, 293],
        [193, 297],
        [214, 293],
        [236, 282],
      ],
    ),
    low = fold(
      [
        [240, 268],
        [219, 287],
        [193, 295],
        [165, 287],
        [144, 268],
      ],
      [
        [232, 299],
        [214, 309],
        [193, 313],
        [170, 309],
        [153, 299],
      ],
    );
  S.id = 690;
  // the loops round her ears
  for (const [e, a, b, s] of [
    [[122, 214], top[0], low[4], -1],
    [[262, 214], top[4], low[0], 1],
  ] as [Pt, Pt, Pt, number][]) {
    // the one on the far side goes out of sight as she turns
    const w = 2.2 * th * (1 - smooth(((f.yaw || 0) * s - 0.25) / 0.25));
    S.line(through([face(a), mix(face(a), ear(e), 0.55), ear(e)], 5), w, o + 0.03);
    S.line(
      through([face(b), mix(face(b), ear([e[0], e[1] + 26]), 0.6), ear([e[0], e[1] + 12])], 5),
      w,
      o + 0.03,
    );
  }
  const ring = [...through(top, 6), ...through(low, 6), top[0]].map(face);
  S.mask(ring, o, "sky");
  S.line(ring, 3.8 * th, o, "ink", 0, 1, 0.95);
  for (const k of [0.34, 0.64]) {
    const pleat = through(
      [
        mix(top[0], low[4], k),
        mix(top[1], low[3], k),
        mix(top[2], low[2], k),
        mix(top[3], low[1], k),
        mix(top[4], low[0], k),
      ],
      5,
    );
    S.line(pleat.slice(2, -2).map(face), 1.9 * th * (1 - 0.4 * down), o + 0.04, "white");
  }
}

/* ---------- the film ---------- */
export function operationFilm(): Film {
  const T = ROUND,
    sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);

  /** Stitches done so far, 0 to STITCHES; the needle dips in the middle of each. */
  const sewn = (t: number) => clamp((t - SEW) / (SEWN - SEW)) * STITCHES;
  const seam = (n: number) => tearAt(clamp(n / STITCHES));

  /* her right hand (on our right) is led by the tip of what it holds */
  const TIP: Pt = [43, 2];
  const mid = tearAt(0.5);
  const tipX = sp(
      [
        [0, 82],
        [1.35, 82],
        [1.8, 128],
        [2.4, mid[0]],
        [PULL, mid[0]],
        [3.75, 78],
        [DROP - 0.15, DISH[0] - 2],
        [DROP + 0.3, DISH[0] - 1],
        [SEW - 0.55, DISH[0] - 6],
        [SEW - 0.05, seam(0)[0]],
      ].concat([
        [SEWN + 0.05, seam(STITCHES)[0]],
        [CUT - 0.15, 96],
        [CUT + 0.5, DISH[0] - 4],
        [12.1, 70],
        [13.8, 70],
        [14.5, DISH[0] - 4],
        [15.4, 82],
      ]) as Key[],
      3,
      0.82,
    ),
    tipY = sp(
      [
        [0, -312],
        [1.35, -312],
        [1.8, -224],
        [2.4, mid[1] - 10],
        [2.65, mid[1]],
        [PULL, mid[1] - 1],
        [3.75, -196],
        [DROP - 0.15, DISH[1] - 14],
        [DROP + 0.3, DISH[1] - 10],
        [DROP + 0.6, DISH[1] - 4],
        [SEW - 0.55, DISH[1] - 22],
        [SEW - 0.05, seam(0)[1] - 8],
        [SEWN + 0.05, seam(STITCHES)[1] - 8],
        [CUT - 0.15, -196],
        [CUT + 0.5, DISH[1] - 4],
        [12.1, -238],
        [13.8, -238],
        [14.5, DISH[1] - 4],
        [15.5, -312],
      ],
      3,
      0.82,
    ),
    aimR = sp(
      [
        [0, -86],
        [1.3, -86],
        [1.8, 18],
        [2.35, 128],
        [PULL, 126],
        [3.7, 96],
        [DROP, 60],
        [SEW - 0.6, 62],
        [SEW, 142],
        [SEWN, 112],
        [CUT - 0.1, 70],
        [CUT + 0.5, 62],
        [12.0, 184],
        [13.8, 184],
        [14.45, 62],
        [15.5, -86],
      ],
      2.6,
      0.85,
    );
  /** Fingers: 1 closed round a tool, 0 a flat hand. Then the thumbs-up. */
  const cheer = sp(
    [
      [0, 0],
      [CUT + 0.55, 0],
      [11.9, 1],
      [13.8, 1],
      [14.35, 0],
    ],
    3.2,
    0.8,
  );

  /* her left hand: up, on the page, at her mask */
  const leftX = sp(
      [
        [0, -72],
        [1.4, -72],
        [2.2, -72],
        [CUT + 0.1, -70],
        [MASK_DOWN - 0.75, -86],
        [MASK_DOWN - 0.35, -24],
        [MASK_DOWN + 0.1, -21],
        [12.9, -66],
        [13.8, -66],
        [MASK_UP - 0.4, -21],
        [MASK_UP + 0.05, -21],
        [15.7, -72],
      ],
      3,
      0.85,
    ),
    leftY = sp(
      [
        [0, -262],
        [1.4, -262],
        [2.2, -168],
        [CUT + 0.1, -168],
        [MASK_DOWN - 0.75, -222],
        [MASK_DOWN - 0.35, -256],
        [MASK_DOWN + 0.1, -238],
        [12.9, -164],
        [13.8, -164],
        [MASK_UP - 0.4, -236],
        [MASK_UP + 0.05, -254],
        [15.7, -262],
      ],
      3,
      0.85,
    ),
    aimL = sp(
      [
        [0, -94],
        [1.4, -94],
        [2.2, 46],
        [CUT + 0.1, 46],
        [MASK_DOWN - 0.3, -22],
        [MASK_DOWN + 0.1, -14],
        [12.9, 62],
        [13.8, 62],
        [MASK_UP - 0.4, -14],
        [MASK_UP + 0.05, -22],
        [15.7, -94],
      ],
      2.8,
      0.85,
    ),
    fanL = sp(
      [
        [0, 9],
        [1.5, 9],
        [2.2, 5],
        [CUT, 5],
        [MASK_DOWN - 0.2, 2],
        [13, 4],
        [MASK_UP, 2],
        [15.8, 9],
      ],
      3,
      0.8,
    ),
    curlL = sp(
      [
        [0, 2],
        [1.5, 2],
        [2.2, 16],
        [CUT, 16],
        [MASK_DOWN - 0.3, 34],
        [MASK_DOWN + 0.2, 38],
        [13, 16],
        [MASK_UP - 0.4, 38],
        [MASK_UP, 34],
        [15.8, 2],
      ],
      3,
      0.85,
    );

  const down = sp(
    [
      [0, 0],
      [MASK_DOWN - 0.32, 0],
      [MASK_DOWN + 0.05, 1],
      [MASK_UP - 0.35, 1],
      [MASK_UP + 0.03, 0],
    ],
    4.5,
    0.85,
  );
  const roll = sp(
      [
        [0, 0],
        [1.4, 1],
        [2.4, 6],
        [PULL, 7],
        [DROP, 9],
        [SEW, 6],
        [8, 8],
        [SEWN, 7],
        [CUT, 3],
        [12, -5],
        [13, -7],
        [13.9, -3],
        [15.4, 2],
      ],
      1.8,
      0.6,
    ),
    yaw = sp(
      [
        [0, 0],
        [1.4, 0],
        [2.2, 0.4],
        [PULL, 0.4],
        [DROP, 0.85],
        [SEW - 0.2, 0.35],
        [SEWN, 0.6],
        [CUT + 0.3, 0.75],
        [11.7, 0],
        [13.9, 0],
        [14.6, 0.2],
        [15.4, -0.2],
        [16.2, 0],
      ],
      2.6,
      0.75,
    ),
    pitch = sp(
      [
        [0, 0],
        [1.4, 0],
        [2.2, 0.6],
        [PULL, 0.6],
        [3.8, 0.25],
        [DROP, 0.55],
        [SEW, 0.62],
        [SEWN, 0.62],
        [CUT, 0.2],
        [11.7, -0.05],
        [13.9, 0],
        [15.3, 0.45],
        [16.2, 0],
      ],
      2.8,
      0.7,
    );
  const lookX = track(T, [
      [0, 0],
      [1.4, 0],
      [1.6, 0.4],
      [PULL, 0.45],
      [3.8, 0.7],
      [DROP, 1],
      [SEW - 0.6, 1],
      [SEW - 0.2, 0.3],
      [SEWN, 0.75],
      [CUT + 0.2, 0.9],
      [11.4, 0],
      [14, 0],
      [14.3, 0.8],
      [15.1, 0.3],
      [15.9, -0.4],
      [16.2, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [1.4, 0],
      [1.6, 0.9],
      [PULL, 0.9],
      [3.8, 0.4],
      [DROP, 0.9],
      [SEWN, 0.95],
      [CUT - 0.2, 0.3],
      [CUT + 0.3, 0.8],
      [11.4, 0],
      [14, 0],
      [14.3, 0.8],
      [15.9, 0.8],
      [16.2, 0],
    ]),
    lids = track(T, [
      [0, 0],
      [1.4, 0],
      [1.7, 0.34],
      [SEWN, 0.36],
      [CUT, 0.1],
      [11.4, 0],
      [16, 0],
    ]),
    brow = sp(
      [
        [0, 3],
        [1.4, 3],
        [2.2, 0],
        [PULL, 0],
        [PULL + 0.4, 7],
        [DROP + 0.3, 3],
        [SEW, 0],
        [SEWN, 0],
        [CUT, 5],
        [12, 6],
        [13.8, 4],
        [15.2, 4],
      ],
      4,
      0.6,
    );
  const bunX = spring(T, (t) => -roll(t - 0.02) * 0.7, 2.6, 0.3);

  function scene(time: number, seed = 0, intro = 1) {
    const t = ((time % T) + T) % T,
      S = lightSheet(seed, intro),
      idle = Math.sin((t * TAU * 5) / T),
      joy = span(t, 11.75, 14.1, 0.25),
      hop = 3 * bump(t, 12.0, 0.5) + 2 * bump(t, 12.55, 0.4),
      lean = 0.7 * idle + 2.6 * span(t, 2.0, CUT - 0.2, 0.5) - 1.5 * joy;
    const hip: Pt = [0, HIP + 0.4 * idle],
      up = (x: number, y: number): Pt => {
        const [u, v] = rot(x, y, lean * RAD);
        return [hip[0] + u, hip[1] + v - hop * 0.6];
      },
      Q = (x: number, y: number): Pt => {
        const p = up(x, y + NECK - HIP);
        return [p[0], p[1] - 0.8 * idle];
      };
    const n = sewn(t),
      sewing = t > SEW - 0.35 && t < CUT + 0.05,
      done = n / STITCHES,
      calm = t > 13.9 ? 1 - smooth((t - TURN - 0.2) / 0.8) : smooth((t - SEWN) / 0.9),
      turn = t < TURN ? 0 : clamp((t - TURN) / (TURNED - TURN)),
      closed = t < SEW ? 0 : smooth((t - SEWN + 0.2) / 0.6);

    lamp(S, 1.6 * Math.sin((t * TAU * 2) / T), 0.02);
    // the floor: one soft line
    S.id = 10;
    S.line(
      run((k) => [lerp(-232, 252, k), 2.5 + Math.sin(k * 9)], 40),
      2.2,
      0.02,
      "mist",
      0,
      1,
      0.4,
    );
    drip(S, t, 0.08);
    monitor(S, t, calm, 0.12);

    /* legs in scrubs, white clogs */
    for (const s of [1, -1]) {
      S.id = 200 + s * 20;
      const H = up(s * 12, 0),
        A: Pt = [s * 21, -15],
        K = mix(H, A, 0.52),
        l = tube([H, mix(H, K, 0.5), K, mix(K, A, 0.55), A], [19, 18, 15.5, 14.5, 14.5]);
      const shoe = through(
        [
          [A[0] - s * 13, A[1] + 2],
          [A[0] - s * 14, A[1] + 14.5],
          [A[0] + s * 4, A[1] + 15.5],
          [A[0] + s * 26, A[1] + 15],
          [A[0] + s * 30, A[1] + 8],
          [A[0] + s * 18, A[1] + 0],
          [A[0] + s * 8, A[1] - 6],
        ] as Pt[],
        5,
      );
      S.mask(shoe, 0.24);
      S.line([...shoe, shoe[0]], 3.6, 0.24, "ink", 0, 1, 0.95);
      S.line([shoe[3], [A[0] + s * 8, A[1] + 11.5], [A[0] + s * 27, A[1] + 10.5]], 1.8, 0.26);
      S.mask([...l.ring, ...disc(H[0], H[1], 18)], 0.24, "blue");
      S.line(l.left, 3.7, 0.24);
      S.line(l.right, 3.7, 0.24);
      S.line(
        [
          l.left[l.left.length - 1],
          mix(l.left[l.left.length - 1], l.right[l.right.length - 1], 0.5),
          l.right[l.right.length - 1],
        ],
        3.4,
        0.25,
      );
    }

    /* the scrub top: boxy, short sleeves, V neck, one pocket */
    S.id = 260;
    const body: Pt[] = [
      ...through([Q(-13, -3), Q(-26, 2), Q(-39, 9), Q(-40, 24)], 4),
      ...through([Q(-31, 42), Q(-29, 62), up(-31, 14)], 4),
      ...through([up(-16, 17), up(0, 18), up(16, 17), up(31, 14)], 4),
      ...through([Q(29, 62), Q(31, 42), Q(40, 24), Q(39, 9), Q(26, 2), Q(13, -3)], 4),
      Q(0, 25),
    ];
    S.mask([Q(-9, -28), Q(-13, 0), Q(0, 27), Q(13, 0), Q(9, -28)], 0.28);
    S.line([Q(-8.5, -24), Q(-9, -10), Q(-13, -3)], 3.2, 0.3);
    S.line([Q(8.5, -24), Q(9, -10), Q(13, -3)], 3.2, 0.3);
    S.mask(body, 0.28, "blue");
    S.line(body.slice(0, body.length - 1), 3.8, 0.28, "ink", 0, 1, 0.9);
    S.line([Q(-13, -3), Q(-6.6, 11), Q(0, 25)], 3.6, 0.3);
    S.line([Q(13, -3), Q(6.6, 11), Q(0, 25)], 3.6, 0.3);
    S.line([Q(-18, -1.6), Q(-10, 14), Q(-1, 32), Q(10, 14), Q(18, -1.6)], 1.8, 0.32, "sky");
    S.line([Q(13, 33), Q(13, 48), Q(18, 50), Q(26, 48), Q(26, 33)], 2.2, 0.32, "sky");
    S.line([Q(13, 33), Q(19, 33.4), Q(26, 33)], 2.2, 0.32, "sky");
    S.line([Q(17.5, 27), Q(17.5, 38)], 3, 0.33, "white");

    /* her head, the cap, the mask */
    const blink = Math.max(
        ...[0.7, 3.5, 5.15, 7.4, 9.1, 11.5, 14.4, 16.3].map((a) => bump(t, a, 0.17)),
      ),
      wink = span(t, 12.95, 13.45, 0.09),
      glad = span(t, 12.05, 12.8, 0.12);
    const pose: Pose = {
      x: Q(0, -12)[0],
      y: Q(0, -12)[1],
      s: HEAD,
      roll: roll(t) + lean * 0.5,
      yaw: yaw(t),
      pitch: pitch(t),
      thick: 0.86,
      band: 0.01, // her hair band is under the cap
      pupil: 7,
      bun: [bunX(t) * 0.4, 0, bunX(t) * 0.8],
      look: [lookX(t), lookY(t)],
      lid: [Math.max(lids(t), blink), Math.max(lids(t), blink, wink < 0.5 ? wink * 1.6 : 0)],
      joy: [glad, Math.max(glad, wink)],
      brow: [brow(t), brow(t) - 3 * wink],
      wide: 0.7 * span(t, PULL + 0.1, 3.9, 0.15),
      blush: span(t, 12.0, 14.1, 0.25),
      mouth: { open: 0.75 * glad, w: 1.05, side: 0.7 * wink, lift: 1 },
    };
    S.id = 560;
    head(S, pose, 0.36);
    cap(S, pose, 0.86, 0.44);
    mask(S, pose, clamp(down(t), -0.03, 1.04), 0.86, 0.5);

    table(S, 0.5);
    book(S, t, t < SEW ? 0 : done, closed, turn, 0.56);

    /* the dish */
    S.id = 540;
    const bowl = (k: number, y: number) => disc(DISH[0], DISH[1] + y, 20 * k, 6.4 * k, 0, 26);
    const wall: Pt[] = [
      [DISH[0] - 20, DISH[1]],
      [DISH[0] - 15, DISH[1] + 9],
      [DISH[0], DISH[1] + 12],
      [DISH[0] + 15, DISH[1] + 9],
      [DISH[0] + 20, DISH[1]],
    ];
    S.mask([...bowl(1, 0)], 0.62);
    S.line([...bowl(1, 0), bowl(1, 0)[0], bowl(1, 0)[1]], 3, 0.62, "ink", 0, 1, 0.95);
    const inDish = t > DROP && t < 16.2;
    if (inDish) {
      const f = t - DROP,
        size = 0.82 * (1 - smooth((t - 15.5) / 0.6)),
        bounce = 9 * Math.abs(Math.cos(f * 9)) * Math.exp(-f * 5.5);
      knotAt(S, [DISH[0], DISH[1] - 1.5 - bounce], size, 0.8, 0.62 + 0.2 * Math.exp(-f * 5));
    }
    S.mask(through(wall, 6), 0.62);
    S.line(through(wall, 6), 3.2, 0.62, "ink", 0, 1, 0.95);

    /* her arms */
    const g = aimR(t),
      wob = sewing ? n - Math.floor(n) : 0;
    let tip: Pt = [tipX(t), tipY(t)];
    if (t > SEW - 0.05 && t < SEWN + 0.02) {
      // down through the page, out, and up with the thread
      const at = seam(Math.min(STITCHES, Math.floor(n) + smooth(wob * 1.3))),
        high = 26 * Math.sin(clamp((wob - 0.42) / 0.58) * Math.PI) ** 0.8;
      tip = [at[0] + 2 + 7 * Math.sin(wob * TAU) * 0.6, at[1] - 1 - high];
      const ease = smooth((t - SEW + 0.05) / 0.25) * (1 - smooth((t - SEWN + 0.2) / 0.22));
      tip = mix([tipX(t), tipY(t)], tip, ease);
    }
    const off = rot(TIP[0], TIP[1], g * RAD),
      wantR: Pt = [tip[0] - off[0], tip[1] - off[1]],
      PR = Q(35, 15),
      PL = Q(-35, 15),
      right = elbow(PR, wantR, 1),
      wave = t < 1.5 || t > 15.8 ? 1.6 * Math.sin((t * TAU * 10) / T) : 0,
      wantL: Pt = [leftX(t), leftY(t) + wave],
      left = elbow(PL, wantL, -1);
    const up2 = clamp(cheer(t));
    const tool = !(up2 > 0.25) && (t < CUT + 0.62 || t > 14.35),
      needle = t > DROP + 0.62 && t < CUT + 0.62;

    const arm = (
      P: Pt,
      j: { E: Pt; W: Pt },
      s: number,
      aim: number,
      h: Omit<Hand, "W" | "g" | "s">,
      side: number,
    ) => {
      S.id = 720 + (s > 0 ? 60 : 0);
      const a = sleeve(P, j.E, j.W, 11.5, 10, 8, [], true);
      hand(S, { W: j.W, g: aim, s: side, ...h }, 0.7);
      S.mask([...a.outer, ...a.inner.slice().reverse()], 0.7);
      S.line(a.outer, 3.6, 0.7);
      S.line(a.inner, 3.4, 0.7);
      // the glove's rolled edge
      const band = tube([mix(j.E, j.W, 0.78), j.W], [10.4, 10]);
      S.mask(disc(j.W[0], j.W[1], 8.6), 0.72, "sky");
      S.mask(band.ring, 0.72, "sky");
      S.line([...band.ring, band.ring[0]], 2.9, 0.72, "ink", 0, 1, 0.9);
      // the short sleeve over the top of the arm
      const m = mix(P, j.E, 0.66),
        cuff = tube([mix(P, j.E, -0.12), mix(P, j.E, 0.3), m], [14.5, 15.5, 15.5]);
      S.mask(cuff.ring, 0.68, "blue");
      const outerSide = s > 0 ? cuff.left : cuff.right,
        innerSide = s > 0 ? cuff.right : cuff.left;
      S.line(outerSide, 3.6, 0.7);
      S.line(innerSide.slice(5), 3.4, 0.7);
      S.line(
        [
          cuff.left[cuff.left.length - 1],
          mix(cuff.left[cuff.left.length - 1], cuff.right[cuff.right.length - 1], 0.5),
          cuff.right[cuff.right.length - 1],
        ],
        3.4,
        0.7,
      );
    };

    const realTip = ((): Pt => [right.W[0] + off[0], right.W[1] + off[1]])();
    const put = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x, y, g * RAD);
      return [right.W[0] + u, right.W[1] + v];
    };
    /* the knot in the page, in the tweezers, on its way to the dish */
    if (t < DROP && turn === 0) {
      const held = t > 2.7,
        pull = smooth((t - 2.75) / 0.45);
      const at: Pt = held ? mix(tearAt(0.5), [realTip[0], realTip[1] + 5], pull) : tearAt(0.5);
      // the ends that let go of the page one after the other
      if (held && t < 3.6) {
        S.id = 530;
        for (const [k, till] of [
          [0.3, 3.25],
          [0.52, 3.55],
          [0.72, 3.4],
        ]) {
          if (t > till) continue;
          const from = tearAt(k);
          S.line(
            through([from, [lerp(from[0], at[0], 0.4) + 3, lerp(from[1], at[1], 0.55)], at], 6),
            1.9,
            0,
          );
        }
      }
      knotAt(
        S,
        at,
        0.95 + 0.15 * pull,
        1.6 * pull * Math.sin(t * 5) * 0.3,
        lerp(0.75, 1, pull),
        0.66,
      );
    }

    arm(PL, left, -1, aimL(t), { fan: fanL(t), curl: curlL(t), thumb: -44, tuck: 14 }, 1);

    /* thread, needle or tweezers, then the hand over them */
    if (sewing && t > SEW - 0.05) {
      S.id = 860;
      const last = seam(Math.min(STITCHES, Math.max(0, Math.floor(n + 0.45)))),
        eye = put([43, -9]),
        slack = 10 * (1 - smooth((t - SEWN) / 0.3));
      if (t < CUT)
        S.line(
          through(
            [
              last,
              [
                lerp(last[0], eye[0], 0.55) + 4,
                Math.max(last[1], eye[1]) * 0.45 + Math.min(last[1], eye[1]) * 0.55 + slack,
              ],
              eye,
            ],
            8,
          ),
          2.2,
          0,
          "blue",
          0,
          1,
          0.9,
        );
    }
    if (tool) {
      S.id = 880;
      if (needle) {
        const arc = run((k) => {
          const a = lerp(-2.3, 0.75, k);
          return put([34 + 11 * Math.cos(a), -1 + 9 * Math.sin(a)]);
        }, 12);
        S.line(arc, 2.6, 0, "ink", 0, 1, 0.5);
      } else {
        const wide = 2.2 * (1 - span(t, 2.62, DROP - 0.02, 0.1)) + 1;
        for (const s of [-1, 1]) {
          const jaw = through(
            [
              put([6, s * 1.5 - 2]),
              put([20, s * (wide + 2.6)]),
              put([34, s * (wide + 1)]),
              put([43, s * wide * 0.8]),
            ],
            5,
          );
          S.line(jaw, 3.4, 0.74, "ink", 0, 1, 0.7);
        }
      }
    }
    arm(
      PR,
      right,
      1,
      g,
      {
        fan: lerp(1.5, 0, up2),
        curl: lerp(-17, 0, up2),
        thumb: lerp(-14, -88, up2),
        tuck: lerp(13, -5, up2),
        fist: up2,
      },
      -1,
    );

    /* a job well done: a heart comes off the page */
    const rise = clamp((t - 11.2) / 2.3);
    if (rise > 0 && rise < 1) {
      const [x, y] = page(0.55, 0.6),
        size = 9.5 * smooth(rise / 0.16) * (1 - smooth((rise - 0.8) / 0.2));
      const cx = x + 30 + 76 * smooth(rise * 2.2) + 3 * Math.sin(rise * 9),
        cy = y - 14 - 118 * rise;
      if (size > 0.4)
        S.fill(
          HEART.map(([u, v]): Pt => [cx + u * size, cy + v * size]),
          "blue",
          0,
        );
      star(
        S,
        cx - 24,
        cy + 18,
        5 * smooth(rise / 0.3) * (1 - smooth((rise - 0.6) / 0.2)),
        12,
        "sky",
      );
      star(
        S,
        cx + 21,
        cy + 24,
        4 * smooth((rise - 0.1) / 0.3) * (1 - smooth((rise - 0.7) / 0.2)),
        40,
        "sky",
      );
    }
    return S.layers;
  }
  return { T, still: 12.55, box: [-244, -486, 508, 500], scene };
}
