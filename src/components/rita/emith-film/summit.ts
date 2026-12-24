// Emith at the top of the home page's library: in a French general's hat, coat and cape she has
// climbed a pile of books, A1 at the bottom and C1 under her boot, and reads on up there. A gust
// takes the cape and the pages, she catches her hat, laughs, and goes back to her book.
// Everything is worked out for a moment t, in her own units, from the book she stands on.
import { head, headAt, type Pose } from "./head.ts";
import { sleeve, cuff, finger } from "./limbs.ts";
import {
  TAU,
  RAD,
  bez,
  bump,
  clamp,
  disc,
  dist,
  f1,
  lerp,
  mix,
  mod,
  rot,
  sheet,
  smooth,
  span,
  through,
  trace,
  type Fill,
  type Film,
  type Layer,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { spring, track, type Key } from "./time.ts";

/** Seconds of one round. The gust is strongest at GUST, and she has her hat in hand from CATCH to LET_GO. */
export const ROUND = 14;
export const GUST = 7.4,
  CATCH = 7.15,
  LET_GO = 9.3;
/** The books under her, from the ground up. */
export const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;

const HEAD = 0.6,
  HIP = -150,
  NECK = -234;

/* ---------- small helpers ---------- */
/** A tube round a run of points, each with its own radius: both sides and the whole ring. */
function tube(mid: Pt[], r: number[]) {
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
/** From 0 to 1 with a small spring past it. */
const pop = (k: number, at: number, long: number) => {
  const u = clamp((k - at) / long) - 1;
  return 1 + 2.5 * u * u * u + 1.5 * u * u;
};
/** Fewer points where a line runs straight on: the same picture at half the work. */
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
/** The pen's sheet, drawing with fewer points. */
function lightSheet(seed: number): Sheet {
  const S = sheet(seed, 1, 0.55),
    { line, mask } = S;
  S.line = (pts, ...rest) => line.call(S, thin(pts, 5.5), ...rest);
  S.mask = (pts, ...rest) => mask.call(S, thin(pts, 3), ...rest);
  return S;
}
/** The joint between two bones; side says which way it bends. */
function joint(P: Pt, W: Pt, l1: number, l2: number, side: number): { E: Pt; W: Pt } {
  const far = dist(P, W) || 1,
    d = Math.min(far, l1 + l2 - 0.5),
    end = far > d ? mix(P, W, d / far) : W,
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - a * a)),
    u: Pt = [(end[0] - P[0]) / d, (end[1] - P[1]) / d];
  return { E: [P[0] + u[0] * a - u[1] * h * side, P[1] + u[1] * a + u[0] * h * side], W: end };
}

/* ---------- the books she has climbed ---------- */
const GLYPHS: Record<string, string[]> = {
  A: ["M0 0 L5 -14 L10 0", "M2 -5 L8 -5"],
  B: ["M1 0 L1 -14 C10 -14.6 9 -7.6 1.4 -7.4 C11.6 -7.4 11 0.6 1 0"],
  C: ["M10 -11.4 C7 -15.6 0.4 -14.4 0.4 -7 C0.4 0.6 7 1.6 10 -2.6"],
  "1": ["M1.6 -11 L5 -14 L5 0"],
  "2": ["M0.8 -11 C1.4 -15.4 9 -15 8.6 -10.2 C8.2 -6.6 3 -3.6 0.8 0 L9.2 0"],
};
type Volume = {
  x0: number;
  x1: number;
  top: number;
  h: number;
  paper: Fill;
  pen: Fill;
  edge: Fill;
};
/** Spines towards you, narrower as they go up. The top of B2 is the ground she stands on. */
const PILE: Volume[] = [
  { x0: -170, x1: 156, top: 93, h: 30, paper: "blue", pen: "bg", edge: "ink" },
  { x0: -150, x1: 134, top: 62, h: 28, paper: "ink", pen: "white", edge: "white" },
  { x0: -138, x1: 142, top: 31, h: 28, paper: "bg", pen: "ink", edge: "ink" },
  { x0: -122, x1: 104, top: 0, h: 28, paper: "ink", pen: "white", edge: "white" },
  { x0: -108, x1: -4, top: -30, h: 27, paper: "blue", pen: "bg", edge: "ink" },
];
function volume(S: Sheet, v: Volume, name: string, n: number) {
  S.id = 900 + n * 12;
  const { x0, x1, h } = v,
    y = v.top,
    r = 7;
  const ring = trace(
    `M${x0 + r} ${y} L${x1 - r} ${y} C${x1} ${y} ${x1 + 1.5} ${y + h * 0.3} ${x1 + 1.5} ${y + h / 2} C${x1 + 1.5} ${y + h * 0.7} ${x1} ${y + h} ${x1 - r} ${y + h} L${x0 + r} ${y + h} C${x0} ${y + h} ${x0 - 1.5} ${y + h * 0.7} ${x0 - 1.5} ${y + h / 2} C${x0 - 1.5} ${y + h * 0.3} ${x0} ${y} ${x0 + r} ${y}`,
    8,
  );
  S.mask(ring, 0, v.paper);
  S.line(ring, 3.6, 0, v.edge, 0, 1, 0.95);
  // raised bands near both ends, as on an old binding
  const band = (x: number, w: number) => {
    const p: Pt[] = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => [
      x + 1.4 * Math.sin(k * Math.PI) * Math.sign(x - (x0 + x1) / 2),
      y + h * k,
    ]);
    S.line(p, w, 0, v.pen, 0, 1, 0.95);
  };
  const wide = x1 - x0 > 150;
  for (const x of wide ? [x0 + 17, x0 + 24, x1 - 24, x1 - 17] : [x0 + 13, x1 - 13]) band(x, 2.2);
  // its level, by hand
  let x = (x0 + x1) / 2 - 11.5;
  for (const ch of name) {
    for (const d of GLYPHS[ch])
      S.line(
        trace(d, 2).map(([p, q]): Pt => [x + p * 1.08, y + h / 2 + 7.6 + q * 1.08]),
        3.1,
        0,
        v.pen,
        0,
        1,
        0.9,
      );
    x += 13.5;
  }
}

/** A ring of light on the ground and the pile on it. It only wobbles, so each wobble is drawn once. */
const GROUNDS = new Map<number, { layers: Layer[]; ends: number[] }>();
function ground(seed: number) {
  const known = GROUNDS.get(seed);
  if (known) return known;
  const S = lightSheet(seed);
  S.id = 20;
  S.line(disc(-8, 131, 196, 6.5, 0, 48).concat([[188, 131]]), 1.8, 0, "mist", 0, 1, 0.9);
  /** Where the ring ends, then where each book does. */
  const ends = [S.layers.length];
  PILE.forEach((v, n) => {
    volume(S, v, LEVELS[n], n);
    ends.push(S.layers.length);
  });
  const drawn = { layers: S.layers, ends };
  if (GROUNDS.size < 12) GROUNDS.set(seed, drawn);
  return drawn;
}

/* ---------- her hat ---------- */
const HAT_BACK = trace(
  "M58 138 C104 118 126 48 192 42 C258 48 280 118 326 138 L320 152 L64 152 L58 138",
);
const HAT = trace(
  "M40 158 C32 148 44 138 62 134 C108 122 128 66 192 60 C256 66 276 122 322 134 C340 138 352 148 344 158 C338 168 324 166 312 163 C276 154 234 150 192 150 C150 150 108 154 72 163 C60 166 46 168 40 158",
);
const HAT_BRAID = trace(
  "M58 151 C62 146 70 145 80 142 C120 128 140 78 192 73 C244 78 264 128 304 142 C314 145 322 146 326 151",
);
function hat(S: Sheet, f: Pose, tilt: number, lift: number, th: number, o: number) {
  const at = headAt(f),
    put =
      (z: number, up = 0) =>
      (p: Pt): Pt => {
        const [u, v] = rot(p[0] - 192, p[1] - 150, tilt * RAD);
        return at(z)([192 + u, 150 + v - lift - up]);
      };
  S.id = 520;
  S.mask(HAT_BACK.map(put(0.1)), o, "ink");
  S.line(HAT_BACK.map(put(0.1)), 3.4 * th, o, "white", 0, 0.8);
  const front = put(0.55);
  S.mask(HAT.map(front), o, "ink");
  S.line(HAT.map(front), 4.6 * th, o, "white", 0, 1, 0.95);
  S.line(HAT_BRAID.map(front), 2.2 * th, o + 0.08, "mist", 0, 1, 0.9);
  // the loop, its button and the cockade
  const cx = 240,
    cy = 112;
  for (const d of [-5, 5])
    S.line(
      [
        [cx + d * 0.7, cy + 6],
        [cx + 3 + d, cy + 24],
        [cx + 7 + d, cy + 39],
      ].map((p) => front(p as Pt)),
      2.6 * th,
      o + 0.1,
      "white",
    );
  const ring = (r: number, fill: Fill) =>
    S.fill(disc(cx, cy, r, r, 0, 20).map(front), fill, o + 0.1);
  ring(19, "white");
  ring(16, "blue");
  ring(9.5, "bg");
  ring(5, "blue");
}

/** Her hair's outline from ear to ear, for behind the head. */
const BOB = trace(
  "M118 140 C98 166 94 206 104 240 C108 260 120 278 138 281 C152 283 166 284 176 276 L214 276 C224 282 240 282 254 275 C268 268 274 252 276 236 C284 200 280 166 262 140 L118 140",
  8,
);

/* ---------- the film ---------- */
export function summitFilm(): Film {
  const T = ROUND,
    sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  /** The wind: a breeze, then the gust. */
  const wind = sp(
    [
      [0, 0.28],
      [2, 0.42],
      [4, 0.24],
      [6.3, 0.3],
      [GUST - 0.4, 1.1],
      [GUST + 0.9, 1],
      [LET_GO - 0.4, 0.75],
      [LET_GO + 0.7, 0.3],
      [12, 0.42],
    ],
    1.5,
    0.6,
  );
  const roll = sp(
    [
      [0, 5],
      [2.6, 7],
      [5.2, 5],
      [5.6, -2],
      [6.8, -1],
      [CATCH, -9],
      [8, -7],
      [8.7, -10],
      [LET_GO, -4],
      [10.4, 2],
      [11.6, 0],
      [12.4, 5],
    ],
    1.9,
    0.55,
  );
  const yaw = sp(
    [
      [0, 0.75],
      [5.2, 0.75],
      [5.5, 0.05],
      [6.9, 0],
      [CATCH, -0.35],
      [8, -0.1],
      [LET_GO, 0],
      [11.6, 0.05],
      [12, 0.75],
    ],
    2.6,
    0.7,
  );
  const pitch = sp(
    [
      [0, 0.55],
      [5.2, 0.55],
      [5.5, -0.05],
      [6.9, 0],
      [CATCH, 0.35],
      [8, 0],
      [LET_GO, 0],
      [11.7, 0],
      [12.1, 0.55],
    ],
    2.8,
    0.6,
  );
  const lookX = track(T, [
      [0, 0.35],
      [1.1, 0.95],
      [1.25, 0.35],
      [2.2, 0.95],
      [2.6, 0.3],
      [3.7, 0.95],
      [3.85, 0.35],
      [4.9, 0.95],
      [5.3, 0.6],
      [5.45, 0],
      [6.8, 0],
      [6.95, -0.6],
      [7.5, -0.6],
      [7.7, 0],
      [11.75, 0],
      [11.95, 0.5],
    ]),
    lookY = track(T, [
      [0, 0.85],
      [5.3, 0.9],
      [5.45, 0],
      [6.8, 0],
      [6.95, -0.9],
      [7.5, -0.9],
      [7.7, 0],
      [11.75, 0],
      [11.95, 0.85],
    ]);
  const lids = track(T, [
    [0, 0.42],
    [5.3, 0.42],
    [5.42, 0],
    [11.75, 0],
    [11.95, 0.42],
  ]);
  const brow = sp(
    [
      [0, 1],
      [2.5, 5],
      [3.4, 1],
      [5.3, 1],
      [5.6, 6],
      [6.7, 4],
      [CATCH - 0.1, 10],
      [7.9, 6],
      [LET_GO, 3],
      [10.8, 5],
      [12, 1],
    ],
    4,
    0.6,
  );
  const grin = sp(
    [
      [0, 0],
      [CATCH + 0.4, 0],
      [7.9, 0.95],
      [8.9, 0.8],
      [LET_GO + 0.1, 0.1],
      [LET_GO + 0.3, 0],
    ],
    5,
    0.7,
  );
  /** The hand from her waistcoat to her hat: 0 tucked in, 1 out in front, 2 on the brim. */
  const reach = sp(
    [
      [0, 0],
      [6.65, 0],
      [6.85, 0.95],
      [CATCH, 2],
      [LET_GO - 0.2, 2],
      [LET_GO + 0.3, 1.1],
      [LET_GO + 0.75, 0.9],
      [LET_GO + 1.15, 0],
    ],
    3.4,
    0.8,
  );
  const hatLift = sp(
      [
        [0, 0],
        [6.45, 0],
        [6.95, 13],
        [CATCH + 0.1, 1],
        [8.2, 3],
        [8.5, 0],
      ],
      4.4,
      0.42,
    ),
    hatTilt = sp(
      [
        [0, -5],
        [6.4, -5],
        [6.95, 9],
        [CATCH + 0.15, -7],
        [9.6, -4],
        [10.4, -5],
      ],
      3.6,
      0.4,
    );
  /** The leaf she turns, and the ones the gust turns: how far over from right to left. */
  const LEAVES: [number, number][] = [
    [2.35, 0.85],
    [6.7, 0.5],
    [7.0, 0.45],
    [7.35, 0.45],
    [7.7, 0.45],
    [8.1, 0.55],
  ];
  const bunX = spring(T, (t) => -roll(t - 0.02) * 0.6 - 9 * (wind(t) - 0.3), 2.6, 0.3);

  function scene(time: number, seed = 0, intro = 1) {
    const t = mod(time, T),
      S = lightSheet(seed),
      w = wind(t),
      idle = Math.sin((t * TAU) / (T / 4)),
      laugh = span(t, 7.8, 8.9, 0.15),
      shake = laugh * Math.sin(t * TAU * 3.6) * 1.1,
      lean = 1.2 * idle - 2.4 * (w - 0.3);
    const hip: Pt = [0, HIP + 0.5 * idle],
      up = (x: number, y: number, f = 1): Pt => {
        const [u, v] = rot(x, y, lean * f * RAD);
        return [hip[0] + u, hip[1] + v];
      },
      Q = (x: number, y: number): Pt => {
        const p = up(x, y + NECK - HIP);
        return [p[0], p[1] - 0.9 * idle + shake];
      };

    /* the cape: a cloth between a line that flies from her left shoulder and one that falls behind her */
    const wave = (t * TAU * 11) / T,
      flow = (u: number, v: number): Pt => {
        const A: Pt[] = [
            Q(-30, 2),
            [-78, lerp(-226, -262, w)],
            [lerp(-104, -150, w), lerp(-130, -262, w)],
            [lerp(-146, -214, w), lerp(-96, -214, w)],
          ],
          B: Pt[] = [
            Q(30, 4),
            [26, -170],
            [lerp(-6, -40, w), lerp(-110, -128, w)],
            [lerp(-34, -118, w), lerp(-44, -76, w)],
          ],
          at = (c: Pt[]): Pt => {
            const q = 1 - u,
              k = [q * q * q, 3 * q * q * u, 3 * q * u * u, u * u * u];
            return [
              c.reduce((s, p, i) => s + p[0] * k[i], 0),
              c.reduce((s, p, i) => s + p[1] * k[i], 0),
            ];
          };
        const a = at(A),
          b = at(B),
          p = mix(a, b, v),
          l = dist(a, b) || 1,
          // folds run along the cloth, waves run down it
          cross = (5 + 7 * w) * u * Math.sin(u * 5.2 - wave + v * 2),
          out =
            (3 + 5 * w) * u * u * Math.sin(v * TAU * 2.5 + 0.8 - wave * 0 + 0.5 * Math.sin(wave));
        const n: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        return [p[0] + n[0] * cross - n[1] * out * 1.6, p[1] + n[1] * cross + n[0] * out * 1.6];
      },
      run = (f: (k: number) => Pt, n: number): Pt[] =>
        Array.from({ length: n + 1 }, (_, i) => f(i / n));
    S.id = 40;
    const capeTop = run((k) => flow(k, 0), 16),
      hem = run((k) => flow(1, k), 36),
      capeLow = run((k) => flow(1 - k, 1), 16);
    S.mask([...capeTop, ...hem, ...capeLow], 0.3, "blue");
    for (const [v, from, wd, fill] of [
      [0.2, 0.3, 2.6, "ink"],
      [0.4, 0.42, 3, "ink"],
      [0.6, 0.3, 3, "ink"],
      [0.8, 0.4, 2.6, "ink"],
      [0.11, 0.45, 2, "sky"],
      [0.5, 0.6, 2, "sky"],
      [0.9, 0.55, 2, "sky"],
    ] as [number, number, number, Fill][])
      S.line(
        run((k) => flow(lerp(from, 0.995, k), v), 12),
        wd,
        0.4,
        fill,
        0,
        1,
        0.25,
      );
    // a light edge along the hem
    S.line(
      run((k) => flow(0.965, lerp(0.02, 0.98, k)), 36),
      1.8,
      0.42,
      "sky",
      0,
      1,
      0.9,
    );

    /* the tail of her coat, behind her legs */
    S.id = 80;
    const sway = 7 * (w - 0.3) + 1.2 * Math.sin(wave);
    const tail = through(
      [
        up(-21, -20),
        up(-34 + sway * 0.3, 14),
        up(-43 - sway, 54),
        up(-41 - sway * 1.3, 82),
        up(-20 - sway * 1.3, 76),
        up(-8 - sway * 0.5, 40),
        up(-2, -4),
      ],
      6,
    );
    S.mask(tail, 0.34);
    S.line(tail, 3.6, 0.34);
    S.line([up(-28, 28), up(-34 - sway, 54), up(-33 - sway * 1.25, 74)], 2.4, 0.36, "blue");

    /* legs: white breeches, tall black boots; one stands on B2, the other on C1 */
    const legs = [
      { s: 1, H: up(12, -2), A: [20, -15] as Pt, turn: 0 },
      { s: -1, H: up(-12, -2), A: [-58, -45] as Pt, turn: 0 },
    ].map((l) => ({ ...l, K: joint(l.H, l.A, 70, 69, l.s > 0 ? -1 : 1).E }));
    for (const { s, H, A, K } of legs) {
      S.id = 100 + s * 20;
      const thigh = tube([H, mix(H, K, 0.5), K, mix(K, A, 0.16)], [17.5, 16, 13.5, 12.5]);
      S.mask([...thigh.ring, ...disc(H[0], H[1], 16)], 0.4);
      S.line(thigh.left, 3.7, 0.4);
      S.line(thigh.right, 3.7, 0.4, "ink", 0, 1, 0.3);
      // the boot in one line: shaft, heel, sole, toe
      const l = dist(K, A) || 1,
        d: Pt = [(A[0] - K[0]) / l, (A[1] - K[1]) / l],
        n: Pt = [-d[1] * s, d[0] * s].map((q) => -q) as Pt, // towards the toe
        on = (k: number, r: number): Pt => [
          lerp(K[0], A[0], k) + n[0] * r,
          lerp(K[1], A[1], k) + n[1] * r,
        ],
        foot = (x: number, y: number): Pt => [A[0] + s * x, A[1] + y];
      const boot = [
        ...through(
          [on(0.12, -14.5), on(0.34, -14.5), on(0.62, -12), on(0.86, -10), foot(-11, 4)],
          5,
        ),
        foot(-12, 14.5),
        foot(-2, 14.5),
        foot(0, 12.4),
        ...through(
          [
            foot(4, 14),
            foot(20, 14.6),
            foot(31, 13.5),
            foot(34, 8),
            foot(27, 1.5),
            foot(14, -4),
            on(0.84, 11),
            on(0.6, 12.5),
            on(0.34, 15),
            on(0.12, 16),
          ],
          5,
        ),
      ];
      S.mask(boot, 0.44, "ink");
      S.line([...boot, boot[0]], 3.6, 0.44, "white", 0, 1, 0.95);
      S.line(through([on(0.42, 8.5), on(0.6, 6.5), on(0.8, 5)], 5), 2, 0.48, "mist");
      const top = through([on(0.06, -16), on(0.02, 0), on(0.1, 17.5)], 6),
        low = through([on(0.27, 16.5), on(0.21, 0), on(0.24, -15.5)], 6);
      S.mask([...top, ...low], 0.46, "ink");
      S.line([...top, ...low, top[0]], 3.4, 0.46, "white", 0, 1, 0.95);
    }

    /* waistcoat, breeches' top, shirt */
    S.id = 200;
    const belly: Pt[] = [
      up(-22, 6),
      ...through([Q(-24, 26), Q(-23, 54), up(-23, 0)], 4),
      up(-12, 6),
      up(-2, 1),
      up(12, 6),
      ...through([up(23, 0), Q(23, 54), Q(24, 26)], 4),
      Q(14, -2),
      Q(-14, -2),
    ];
    S.mask(
      [up(-24, -12), up(-26, 8), up(-10, 20), up(0, 14), up(10, 20), up(26, 8), up(24, -12)],
      0.38,
    );
    S.line([up(0, 4), up(-0.5, 16)], 2.6, 0.42);
    S.mask(belly.slice(1), 0.38, "blue");
    S.line([up(-24, 0), up(-12, 6), up(-1, 0), up(12, 6), up(24, 0)], 3.4, 0.4);
    S.line([Q(3, 24), Q(3.5, 50), up(-1, 0)], 2.6, 0.42);
    for (const y of [32, 45, 58, 71]) S.fill(disc(...Q(9, y), 2.1, 2.1, 0, 10), "bg", 0.44);

    /* coat fronts: cut away below, blue facings turned out over the chest */
    for (const s of [-1, 1]) {
      S.id = 230 + s * 10;
      const front = [
        ...through([Q(s * 13, 0), Q(s * 25, 3), Q(s * 40, 9), Q(s * 41, 20)], 4),
        ...through([Q(s * 32, 44), up(s * 26, -22), up(s * 27, -6), up(s * 31, 12)], 5),
        ...through(
          [up(s * 24, 10), up(s * 20, -10), up(s * 16, -28), Q(s * 14, 36), Q(s * 13, 18)],
          5,
        ),
      ];
      S.mask(front, 0.42);
      S.line([...front, front[0]], 3.7, 0.42, "ink", 0, 1, 0.9);
      const lapel = through(
        [
          Q(s * 13, 4),
          Q(s * 24, 10),
          Q(s * 31, 20),
          Q(s * 27, 34),
          Q(s * 19, 50),
          Q(s * 14.5, 40),
          Q(s * 13, 20),
          Q(s * 13, 4),
        ],
        4,
      );
      S.mask(lapel, 0.44, "sky");
      S.line(lapel, 2.8, 0.44, "ink", 0, 1, 0.9);
      for (const [x, y] of [
        [24, 19],
        [22.5, 31],
      ])
        S.fill(disc(...Q(s * x, y), 1.9, 1.9, 0, 10), "bg", 0.48);
    }

    /* neck, white cravat, standing blue collar */
    S.id = 260;
    S.mask([Q(-9, -26), Q(-9.5, 2), Q(9.5, 2), Q(9, -26)], 0.42);
    const cravat = through(
      [
        Q(-12, -8),
        Q(-13, 2),
        Q(-9, 12),
        Q(-6, 26),
        Q(0, 31),
        Q(6, 26),
        Q(9, 12),
        Q(13, 2),
        Q(12, -8),
      ],
      5,
    );
    S.mask(cravat, 0.44);
    S.line(cravat, 3.2, 0.44);
    S.line([Q(-12, -8), Q(-6, -6), Q(6, -6), Q(12, -8)], 2.6, 0.44);
    S.line([Q(-9, 5), Q(-1, 9), Q(8, 4)], 2.4, 0.46);
    S.line([Q(-3, 12), Q(-2, 24)], 2, 0.46);
    S.line([Q(3, 12), Q(2.6, 20)], 2, 0.46);
    for (const s of [-1, 1]) {
      const collar = through(
        [Q(s * 10, 6), Q(s * 15, -12), Q(s * 21, -14), Q(s * 24, 2), Q(s * 18, 8), Q(s * 10, 6)],
        5,
      );
      S.mask(collar, 0.45, "blue");
      S.line(collar, 3, 0.45);
    }

    /* the arm that is tucked into her waistcoat, and catches the hat */
    const face: Pose = {
      x: Q(0, -12)[0],
      y: Q(0, -13)[1],
      s: HEAD,
      roll: roll(t) + lean + shake,
      yaw: yaw(t),
      pitch: pitch(t),
      thick: 0.86,
      band: 1.1,
      pupil: 7,
      nape: 78,
      bun: [bunX(t) * 0.4, 0, bunX(t) * 0.8],
      look: [lookX(t), lookY(t)],
    };
    const go = reach(t),
      brim = headAt(face)(0.6)([92, 170]),
      P = Q(-35, 13),
      tucked = Q(-19, 47),
      out: Pt = [P[0] - 80, P[1] + 46],
      onHat: Pt = [brim[0] - 8, brim[1] + 24],
      // out to the side at arm's length, then up round her shoulder to the brim
      swing = smooth(go - 1),
      from = Math.atan2(out[1] - P[1], out[0] - P[0]),
      to = Math.atan2(onHat[1] - P[1], onHat[0] - P[0]) + TAU,
      far = lerp(dist(P, out), Math.min(90, dist(P, onHat)), swing),
      wrist: Pt =
        go < 1
          ? mix(tucked, out, smooth(go))
          : [
              P[0] + Math.cos(lerp(from, to, swing)) * far,
              P[1] + Math.sin(lerp(from, to, swing)) * far,
            ];
    // the arm is straight as it passes her side, where its elbow turns from down to out
    const right = joint(P, wrist, 48, 47, go < 1 ? 1 : -1);
    const rightArm = () => {
      const { E, W } = right,
        a = sleeve(P, E, W, 13, 12, 10, [Q(-20, 3), Q(-31, 5)], -1),
        g = Math.atan2(W[1] - E[1], W[0] - E[0]);
      const M = ([x, y]: Pt): Pt => {
        const [u, v] = rot(x, y, g);
        return [W[0] + u, W[1] + v];
      };
      S.id = 300;
      const fingers = go > 0.5 ? clamp((go - 0.6) / 0.8) : 0;
      // the back of the hand, then four fingers and the thumb
      const palm = through(
        [
          [-2, -8.5],
          [7, -9.5],
          [15, -8],
          [17, 0],
          [15, 8],
          [7, 9.5],
          [-2, 8.5],
        ],
        5,
      );
      [-7, -2.6, 2.2, 6.6].forEach((y, i) => {
        const f = finger(
          12,
          y,
          [12, 15, 15, 12][i] * lerp(0.6, 1, fingers),
          3.9,
          (i - 1.5) * (2 + 7 * fingers),
          9 - 5 * fingers,
        );
        S.mask(f.line.map(M), 0.5);
        S.line(f.line.map(M), 3, 0.5);
      });
      S.mask(palm.map(M), 0.5);
      S.line(palm.slice(0, 9).map(M), 3.2, 0.5);
      S.line(palm.slice(-9).map(M), 3.2, 0.5);
      S.mask([...a.outer.slice(3), ...a.inner.slice(3).reverse()], 0.5);
      S.line(a.outer, 3.8, 0.5);
      S.line(a.inner, 3.6, 0.52);
      // a deep blue cuff
      const c1 = cuff(a, 12, 0),
        c2 = cuff(a, 12.4, 15);
      S.mask([...c1, ...c2.slice().reverse()], 0.52, "blue");
      S.line([...c1, ...c2.slice().reverse(), c1[0]], 3.2, 0.52, "ink", 0, 1, 0.9);
    };
    const flap = () => {
      // the waistcoat's edge over her fingers
      const cover: Pt[] = through(
        [Q(-5.5, 32), Q(-8.5, 38), Q(-9.5, 47), Q(-8.5, 57), Q(-5, 65)],
        5,
      );
      S.id = 340;
      S.mask([...cover, Q(13, 65), Q(13, 32)], 0.52, "blue");
      S.line(cover, 3, 0.53);
      S.line([Q(3, 24), Q(3.5, 50), up(-1, 0)], 2.6, 0.42);
      for (const y of [32, 45, 58, 71]) S.fill(disc(...Q(9, y), 2.1, 2.1, 0, 10), "bg", 0.44);
    };
    if (go < 1.05) rightArm();
    if (go < 0.75) flap();

    /* her head and the hat */
    const blink = Math.max(
        ...[0.6, 3.2, 5.36, 6.2, 9.7, 10.1, 11.85, 13.2].map((a) => bump(t, a, 0.17)),
      ),
      wink = span(t, 10.95, 11.4, 0.09),
      glad = span(t, 7.9, 9.0, 0.12);
    const pose: Pose = {
      ...face,
      lid: [Math.max(lids(t), blink), Math.max(lids(t), blink, wink < 0.5 ? wink * 1.6 : 0)],
      joy: [glad, Math.max(glad, wink)],
      brow: [brow(t), brow(t) - 3 * wink],
      wide: span(t, 6.7, 7.6, 0.1),
      blush: span(t, 7.9, 11.6, 0.3),
      mouth: {
        open: clamp(grin(t)),
        o: 0.8 * span(t, 6.75, 7.5, 0.1),
        w: 1.05,
        side: 0.7 * wink,
        lift: 1,
      },
    };
    // on the dark page her hair needs its own soft shape: a bob that curls in under her ears
    S.fill(BOB.map(headAt(pose)(0)), "bg", 0.4);
    S.id = 400;
    head(S, pose, 0.4);
    hat(S, pose, hatTilt(t), hatLift(t), 0.8, 0.62);

    /* the other hand holds her book out, open */
    S.id = 700;
    const bob = 1.4 * Math.sin((t * TAU) / (T / 5)) + shake,
      tilt = (-7 + 1.5 * idle - 5 * (w - 0.3)) * RAD,
      C: Pt = [104 - 2 * (w - 0.3), -196 + bob],
      R = ([x, y]: Pt): Pt => {
        const [u, v] = rot(x, y, tilt);
        return [C[0] + u, C[1] + v];
      },
      L = Q(35, 13),
      left = joint(L, R([-17, 30]), 50, 46, 1);
    {
      const { E, W } = left,
        a = sleeve(L, E, W, 13, 12, 10, [Q(20, 3), Q(31, 5)], 1);
      // the hand under it: a flat palm, fingers along the back cover
      [
        [5, 16, 23, -3],
        [5, 22, 23, 5],
        [3, 28, 20, 14],
      ].forEach(([x, y, l, g], i) => {
        const f = finger(x, y, l, 4.6, g - 4 * i, -9);
        S.mask(f.line.map(R), 0.6);
        S.line(f.line.map(R), 3, 0.6);
      });
      const palm = through(
        [
          [8, 11],
          [-4, 14],
          [-12, 19],
          [-19, 22],
          [-19, 38],
          [-10, 38.5],
          [0, 37],
          [8, 32],
        ] as Pt[],
        5,
      );
      S.mask(palm.map(R), 0.6);
      S.line(palm.slice(0, 16).map(R), 3.2, 0.6);
      S.line(palm.slice(-16).map(R), 3.2, 0.6);
      S.mask([...a.outer.slice(3), ...a.inner.slice(3).reverse()], 0.58);
      S.line(a.outer, 3.8, 0.58);
      S.line(a.inner, 3.6, 0.6);
      const c1 = cuff(a, 12, 0),
        c2 = cuff(a, 12.4, 15);
      S.mask([...c1, ...c2.slice().reverse()], 0.6, "blue");
      S.line([...c1, ...c2.slice().reverse(), c1[0]], 3.2, 0.6, "ink", 0, 1, 0.9);
    }
    openBook(S, R, t, w, LEAVES);
    // the thumb over the page
    S.id = 860;
    const thumb = finger(-9, 19, 21, 4.7, -74, 9);
    S.mask(thumb.line.map(R), 0.78);
    S.line(thumb.line.map(R), 3, 0.78);

    if (go >= 1.05) rightArm();

    /* epaulettes */
    for (const s of [-1, 1]) {
      S.id = 600 + s * 10;
      const c = Q(s * 39, 8);
      for (let i = 0; i < 6; i++) {
        const x = lerp(-9, 11, i / 5) * s,
          y = 3 + 3.2 * Math.sin((i / 5) * Math.PI * 0.8);
        S.line(
          [
            [c[0] + x, c[1] + y - 3],
            [c[0] + x * 1.12 - 2 * (w - 0.3), c[1] + y + 5],
            [c[0] + x * 1.2 - 5 * (w - 0.3), c[1] + y + 11],
          ],
          3,
          0.56,
          "sky",
          0,
          1,
          0.9,
        );
      }
      const pad = disc(c[0], c[1], 14, 6.6, (s * 20 + lean) * RAD, 20);
      S.mask(pad, 0.56, "sky");
      S.line([...pad, pad[0], pad[1]], 3, 0.56, "ink", 0, 1, 0.95);
    }
    const { layers, ends } = ground(seed),
      all = [...layers, ...S.layers];
    if (intro >= 1) return all;
    // like a pop-up book: each book opens out from its middle, then she springs up on top
    return all.map((layer, i) => {
      const n = ends.findIndex((end) => i < end) - 1; // -2 is her, -1 the ring, then the books
      const k = n === -2 ? pop(intro, 0.5, 0.5) : pop(intro, 0.04 + 0.08 * (n + 1), 0.28),
        [cx, cy] = n < 0 ? [-8, 0] : [(PILE[n].x0 + PILE[n].x1) / 2, 0];
      if (k < 0.02) return { ...layer, d: "" };
      const grow = ([x, y]: Pt): Pt =>
        n === -2
          ? [cx + (x - cx) * lerp(0.72, 1, Math.min(k, 1)), y * k]
          : [cx + (x - cx) * k, y + cy];
      return {
        ...layer,
        d: layer.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => grow([+x, +y]).map(f1).join(" ")),
      };
    });
  }
  return { T, still: 5.0, box: [-234, -426, 452, 568], scene };
}

/** An open book seen from a little above: blue cover, white pages, a leaf going over. */
function openBook(S: Sheet, R: (p: Pt) => Pt, t: number, w: number, leaves: [number, number][]) {
  const W = 47;
  /** A point of the open pages: u -1..1 from edge to edge over the fold, v 0 near .. 1 far. */
  const page = (u: number, v: number, sink = 0): Pt => {
    const a = Math.abs(u),
      rise = 9.5 * Math.sin(Math.min(1, a * 1.15) * Math.PI) * (1 - a * 0.35) + 2 * a;
    return [u * lerp(W, W - 6, v), lerp(4, -23, v) - rise + sink * (1 - 0.4 * (1 - a))];
  };
  const row = (v: number, sink = 0, a = -1, b = 1) =>
    Array.from({ length: 25 }, (_, i) => R(page(lerp(a, b, i / 24), v, sink)));
  S.id = 740;
  // cover, a little larger than the pages
  const lid = [
    ...Array.from({ length: 13 }, (_, i) => {
      const u = lerp(-1.07, 1.07, i / 12);
      return R([u * W, 12 + 1.5 * (1 - Math.abs(u))]);
    }),
    R([W * 0.8, -18]),
    R([0, -14]),
    R([-W * 0.8, -18]),
  ];
  S.mask(lid, 0.66, "blue");
  S.line([...lid, lid[0]], 3.4, 0.66, "ink", 0, 1, 0.95);
  // the block of pages
  S.mask([...row(1), ...row(0, 6).reverse()], 0.7);
  S.line(row(0, 6), 2, 0.72);
  S.line(row(0, 3), 1.5, 0.72);
  S.line(row(0), 2.8, 0.7);
  S.line(row(1), 2.8, 0.7);
  for (const s of [-1, 1])
    S.line([R(page(s, 0, 6)), R(page(s, 0)), R(page(s, 0.5)), R(page(s, 1))], 2.8, 0.7);
  S.line([R(page(0, 0, 5)), R(page(0, 0.5)), R(page(0, 1))], 2.2, 0.72);
  for (const s of [-1, 1])
    for (const [v, end] of [
      [0.24, 0.84],
      [0.43, 0.8],
      [0.62, 0.84],
      [0.8, 0.6],
    ])
      S.line(row(v, 0, s * 0.22, s * end), 1.6, 0.76, s > 0 && v === 0.8 ? "blue" : "mist");
  // leaves on their way over
  leaves.forEach(([at, long], i) => {
    const k = clamp((t - at) / long);
    if (k <= 0 || k >= 1) return;
    S.id = 780 + i * 4;
    const g = smooth(k) * Math.PI,
      bend = 0.5 * Math.sin(k * Math.PI) + 0.1 * w,
      leaf = (v: number): Pt[] => {
        const o: Pt[] = [],
          x = lerp(W, W - 6, v),
          y = lerp(4, -23, v),
          // edge on, its two sides meet
          high = lerp(y, 4, 0.85 * Math.sin(g) ** 3) - 2 - Math.sin(g) * x * 0.86,
          tip: Pt = [Math.cos(g) * x, high],
          mid: Pt = [Math.cos(g - bend) * x * 0.55, y - 4 - Math.sin(g - bend) * x * 0.6];
        bez([0, y], [mid[0] * 0.4, y - 9], mid, tip, o, 5);
        return [[0, y] as Pt, ...o].map(R);
      };
    const near = leaf(0),
      far = leaf(1);
    S.mask([...near, ...far.slice().reverse()], 0);
    S.line([...near, ...far.slice().reverse()], 2.6, 0, "ink", 0, 1, 0.9);
  });
}
