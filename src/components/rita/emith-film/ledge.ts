// Emith at the very bottom of the site: she lies on top of the big UZYWA letters, chin in her hand,
// feet in the air, and draws with the end of the blue line that runs behind them. The line becomes a
// flower, a heart, a star; then one tap of her pen and it runs back into the line and off behind
// the letters as a wave (footer-line.ts).
import { head } from "./head.ts";
import { sleeve, cuff, finger } from "./limbs.ts";
import {
  TAU,
  RAD,
  clamp,
  lerp,
  smooth,
  bump,
  span,
  rot,
  mod,
  dist,
  mix,
  through,
  trace,
  sheet,
  type Film,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

/** The tops of the letters, in the drawing's own units. */
export const GROUND = 500;
/** Where the line comes up from behind the letters, and where it ends when nothing is drawn. */
export const ROOT: Pt = [20, 520];
/** Where her shoes end when they swing out. */
export const FEET = 878;
/** Seconds for one drawing, from the pen's first touch to the next one's. */
export const ROUND = 9.4;
const DRAW = 0.55,
  DRAWN = 3.65,
  TAP = 6.55,
  GONE = 7.1;

/* ---------- the three drawings, each one line from the root to its last point ---------- */
const STEM: Pt[] = [ROOT, [20, 494], [18, 466]];
function flower(): Pt[] {
  const c: Pt = [14, 372],
    out: Pt[] = [...STEM, [14, 438], [13, 408]];
  // five petals, each a loop out of the middle and back
  for (let i = 0; i < 5; i++) {
    const a = (90 + 36 + i * 72) * RAD;
    for (let k = i ? 1 : 0; k <= 12; k++) {
      const u = (k / 12) * Math.PI,
        r = 9 + 44 * Math.sin(u) ** 0.8,
        g = a + (k / 12 - 0.5) * 72 * RAD * 1.02;
      out.push([c[0] + Math.cos(g) * r, c[1] + Math.sin(g) * r]);
    }
  }
  // and round the middle once
  for (let k = 1; k <= 9; k++) {
    const g = (90 + (k / 9) * 330) * RAD;
    out.push([c[0] + Math.cos(g) * 9, c[1] + Math.sin(g) * 9]);
  }
  return through(out, 5);
}
function heart(): Pt[] {
  return [
    ...through([...STEM, [15, 450], [13, 436]], 6),
    ...trace(
      "M13 436 C-10 414 -52 392 -50 354 C-48 322 -4 318 13 352 C28 316 78 322 76 358 C74 394 34 414 13 436",
      4,
    ).slice(1),
  ];
}
function star(): Pt[] {
  const c: Pt = [12, 372],
    P = (i: number): Pt => {
      const a = (126 + i * 144) * RAD;
      return [c[0] + Math.cos(a) * 60, c[1] + Math.sin(a) * 60];
    },
    out: Pt[] = through([...STEM, [4, 444], P(0)], 6);
  for (let i = 0; i < 5; i++) {
    const a = P(i),
      b = P(i + 1);
    for (let k = 1; k <= 14; k++) out.push(mix(a, b, k / 14));
  }
  return out;
}
/** A run of points with the way along it, so that a pen can move over it at a steady speed. */
function road(p: Pt[]) {
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + dist(p[i], p[i - 1]));
  const L = at[at.length - 1];
  /** The first part of it, up to u (0 to 1), ending exactly there. */
  const upTo = (u: number): Pt[] => {
    const s = clamp(u) * L;
    let i = 1;
    while (i < p.length - 1 && at[i] < s) i++;
    return [...p.slice(0, i), mix(p[i - 1], p[i], (s - at[i - 1]) / (at[i] - at[i - 1] || 1))];
  };
  return { L, upTo, end: (u: number) => upTo(u).at(-1)! };
}
const DOODLES = [flower, heart, star].map((make) => road(make()));
export const DOODLE_COUNT = DOODLES.length;
/** How much of the line is left standing between two drawings, for her to go on from. */
const REST = 62;

/** The line's end at a moment: the points from the root to the pen, and how far the wave is (0 to 1). */
export function lineEnd(t: number): { end: Pt[]; wave: number } {
  const i = Math.floor(mod(t, ROUND * DOODLE_COUNT) / ROUND),
    u = mod(t, ROUND),
    d = DOODLES[i];
  return { end: d.upTo(drawn(u, d.L)), wave: clamp((u - TAP - 0.18) / 2.5) };
}
function drawn(u: number, L: number) {
  const rest = REST / L;
  if (u < DRAW) return rest;
  if (u < DRAWN) {
    const k = (u - DRAW) / (DRAWN - DRAW);
    return lerp(rest, 1, lerp(k, smooth(k), 0.7));
  }
  if (u < TAP) return 1;
  const k = clamp((u - TAP) / (GONE - TAP));
  return lerp(1, rest, k * k * (2.2 - 1.2 * k));
}

export function ledgeFilm(): Film {
  const R = ROUND;
  const sp = (keys: Key[], hz: number, d: number) => spring(R, track(R, keys), hz, d);
  /* 1 while she looks at you */
  const you = sp(
    [
      [0, 0],
      [3.95, 0],
      [4.2, 1],
      [5.95, 1],
      [6.15, 0],
    ],
    3.2,
    0.75,
  );
  /* 1 while she watches the wave go */
  const watch = sp(
    [
      [0, 0],
      [6.75, 0],
      [7.3, 0.8],
      [8.2, 1],
      [8.75, 0],
    ],
    2.4,
    0.8,
  );
  const roll = sp(
    [
      [0, -3],
      [1.2, -6],
      [2.4, -2],
      [3.6, -6],
      [4.3, 7],
      [5.7, 6],
      [6.3, -2],
      [6.6, -4],
      [7.3, 5],
      [8.3, 6],
      [8.9, -1],
    ],
    1.6,
    0.55,
  );
  const lift = sp(
    [
      [0, 0],
      [3.7, 0],
      [4.0, 1],
      [6.1, 0.9],
      [6.42, 0.75],
      [6.56, -0.12],
      [6.8, 0],
    ],
    4,
    0.75,
  );
  const brow = sp(
    [
      [0, 1],
      [1.5, 3],
      [3.5, 1],
      [4.2, 7],
      [5.6, 5],
      [6.2, 2],
      [6.7, 7],
      [8.3, 6],
      [9, 1],
    ],
    4,
    0.6,
  );
  const open = sp(
    [
      [0, 0],
      [4.05, 0],
      [4.25, 0.85],
      [5.5, 0.6],
      [5.9, 0],
      [6.75, 0],
      [7.0, 0.55],
      [8.1, 0.35],
      [8.6, 0],
    ],
    5,
    0.7,
  );
  /* her feet: slow while she draws, quick when she is pleased */
  const kick = (t: number, s: number) => {
    const u = mod(t, R),
      a = Math.sin((u / R) * TAU * 3 + (s > 0 ? 0 : 2.4)),
      glad = span(u, 4.1, 5.9, 0.4) + 0.7 * span(u, 6.8, 8.3, 0.4);
    return (
      a * 13 * (1 - 0.55 * glad) + glad * 15 * Math.sin(u * TAU * 1.55 + (s > 0 ? 0 : Math.PI))
    );
  };
  const bunX = spring(R, (t) => -roll(t - 0.02) * 0.9, 2.6, 0.28),
    bunY = spring(R, (t) => clamp(-Math.abs(speed(roll, t)) * 0.12, -7, 7), 3, 0.3);

  /* the pen's point: at the line's end while she draws; beside the drawing when it is done */
  const nib = (t: number): Pt => {
    const u = mod(t, R),
      d = DOODLES[Math.floor(mod(t, R * DOODLE_COUNT) / R)],
      next = DOODLES[Math.floor(mod(t + 1.9, R * DOODLE_COUNT) / R)],
      on = u < TAP ? d.end(drawn(Math.min(u, DRAWN), d.L)) : next.end(REST / next.L),
      base: Pt = [20, 474];
    const at =
      u < TAP ? mix(on, base, smooth((u - 3.9) / 2.2)) : mix(base, on, smooth((u - 7) / 1.4));
    const k = lift(t);
    return [at[0] + 34 * k, at[1] - lerp(6, 26, smooth((u - 4.3) / 1.6)) * k];
  };

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 0.8),
      u = mod(t, R),
      br = Math.sin((u * TAU) / (R / 3)),
      y1 = you(u),
      w1 = watch(u),
      laugh = span(u, 4.3, 5.2, 0.15) * Math.sin(u * TAU * 4) * 1.6;

    legs(S, kick(u, -1), kick(u, 1));
    body(S, br);

    // the arm that draws, from behind her chin
    const tip = nib(t),
      g = (-30 + (tip[1] - 420) * 0.09 - 8 * lift(u)) * RAD,
      K = 0.9,
      off = rot(-75 * K, -87 * K, g),
      W: Pt = [tip[0] - off[0], tip[1] - off[1]],
      P: Pt = [214, 422 - br],
      l1 = 104,
      l2 = 100,
      d = clamp(dist(P, W), 30, l1 + l2 - 1),
      to = Math.atan2(W[1] - P[1], W[0] - P[0]),
      A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
      E: Pt = [P[0] + Math.cos(to - A) * l1, Math.min(P[1] + Math.sin(to - A) * l1, GROUND - 21)];
    const a = sleeve(
      P,
      E,
      W,
      24,
      22,
      17,
      [
        [262, 398 - br],
        [238, 398 - br],
      ],
      true,
    );
    S.mask(a.skin, 0.5);
    S.line(a.outer, 4.6, 0.5);
    S.line(a.inner, 4.4, 0.52);
    penHand(S, W, g, K);
    {
      const c = cuff(a, 17.5, 1),
        c2 = cuff(a, 18, 11);
      S.mask([...c, ...c2.slice().reverse()], 0.6);
      S.line(c, 4.1, 0.62);
      S.line(c2, 2.8, 0.64);
    }

    chest(S, br);

    // her head, in her other hand
    const hx = 256 + roll(u) * 0.9,
      hy = 374 - br * 1.2 + laugh + Math.abs(roll(u)) * 0.25;
    const lx = clamp((tip[0] - 250) / 210, -1, 1) * 0.95,
      ly = clamp((tip[1] - 330) / 170, -0.8, 0.8);
    const blink = Math.max(...[0.3, 2.1, 3.85, 6.1, 8.55].map((q) => bump(u, q, 0.17))),
      glad = span(u, 4.35, 5.35, 0.12);
    head(S, {
      x: hx,
      y: hy,
      s: 1,
      roll: roll(u),
      yaw: lerp(lerp(-0.75, 0.05, y1), 0.85, w1),
      pitch: lerp(0.35, 0, y1) * (1 - 0.6 * w1),
      bun: [bunX(u) * 0.6, bunY(u), bunX(u) * 0.8],
      look: [
        lerp(lerp(lx, 0, y1), lerp(-0.2, 0.95, smooth((u - 6.8) / 1.2)), w1),
        lerp(lerp(ly, 0, y1), 0.55, w1),
      ],
      lid: [Math.max(blink, 0.1 * (1 - y1)), Math.max(blink, 0.1 * (1 - y1))],
      joy: [glad, glad],
      brow: [brow(u), brow(u)],
      blush: span(u, 4.1, 6.2, 0.4),
      wide: 0.6 * span(u, 6.8, 8, 0.2),
      mouth: {
        open: clamp(open(u)),
        w: lerp(0.72, 1, Math.max(y1, w1)),
        side: -0.7 * span(u, 0.8, 3.6, 0.3),
      },
    });
    propArm(S, [hx, hy], br);
    return S.layers;
  }
  return { T: R * DOODLE_COUNT, still: R + 4.75, box: [-75, 125, 945, 420], scene };
}

/* ---------- her legs: two shins up from the knees, ankles swinging past each other ---------- */
function legs(S: Sheet, far: number, near: number) {
  for (const [s, a] of [
    [-1, far],
    [1, near],
  ]) {
    S.id = 200 + s * 30;
    const K: Pt = [772 + s * 9, 476 + s * 3],
      g = (-90 + (s < 0 ? -13 : 3) + a) * RAD,
      l = 138,
      A: Pt = [K[0] + Math.cos(g) * l, K[1] + Math.sin(g) * l],
      H: Pt = [660, 462 + s * 4];
    // the shoe, sole up and to the right
    const F = ([x, y]: Pt): Pt => {
      const [p, q] = rot(x, y, g + (14 + a * 0.35) * RAD);
      return [A[0] + p, A[1] + q];
    };
    const shoe = through(
      [
        [-6, -15],
        [8, -17],
        [21, -15],
        [24, -4],
        [24, 14],
        [25, 34],
        [20, 41],
        [11, 39],
        [5, 24],
        [-3, 15],
      ],
      6,
    );
    S.mask(shoe.concat([[-8, 0]]).map(F), 0.8, "blue");
    S.line(shoe.map(F), 4.2, 0.8);
    S.line(
      through(
        [
          [17, -16],
          [17.5, 2],
          [18, 22],
          [16, 40],
        ],
        6,
      ).map(F),
      2.6,
      0.82,
      "white",
    );
    const leg = sleeve(H, K, A, 34, 23, 14, [], false);
    S.mask(leg.skin, 0.74);
    S.line(leg.outer, 4.6, 0.7);
    S.line(leg.inner, 4.6, 0.72);
    S.line(cuff({ ...leg, W: A }, 14.5, 1), 4, 0.78);
    S.line(cuff({ ...leg, W: A }, 15, 11), 2.8, 0.78);
  }
}

/* ---------- her coat, from the shoulders to the hem over her thighs ---------- */
function body(S: Sheet, br: number) {
  S.id = 300;
  const back = through(
    [
      [356, 386 - br * 1.4],
      [392, 390 - br * 1.7],
      [446, 416 - br * 1.2],
      [500, 426 - br * 0.5],
      [548, 412],
      [596, 404],
      [644, 414],
      [682, 436],
      [708, 446],
    ],
    8,
  );
  const hem = through(
    [
      [708, 446],
      [708, 470],
      [702, 499],
    ],
    6,
  );
  const under = through(
    [
      [702, 499],
      [600, 500],
      [480, 500],
      [380, 499],
    ],
    8,
  );
  S.mask([[300, 420], ...back, ...hem, ...under, [300, 499]], 0.4);
  S.line(back, 4.8, 0.4);
  S.line(hem, 4.6, 0.44);
  S.line(under, 4.6, 0.46);
  // the waist's fold, the pocket and the slit
  S.line(
    through(
      [
        [492, 436],
        [504, 450],
        [505, 468],
      ],
      6,
    ),
    3.2,
    0.6,
  );
  S.line(
    through(
      [
        [572, 446],
        [600, 442],
        [630, 448],
      ],
      6,
    ),
    3.4,
    0.62,
  );
  S.line(
    through(
      [
        [572, 446],
        [572, 464],
        [575, 478],
        [598, 480],
        [623, 480],
        [630, 448],
      ],
      6,
    ),
    3,
    0.64,
  );
}

/* ---------- neck and collar, under her chin ---------- */
function chest(S: Sheet, br: number) {
  S.id = 400;
  const y = -br - 8;
  S.mask(
    [
      [232, 350],
      [226, 410 + y],
      [214, 440 + y],
      [226, 499],
      [380, 499],
      [366, 420 + y],
      [300, 404 + y],
      [284, 350],
    ],
    0.5,
  );
  S.line(trace("M219 452 C217 468 220 486 226 499 L352 500"), 4.6, 0.5);
  S.line(trace(`M238 350 C239 376 238 394 234 ${406 + y}`), 4.4, 0.5);
  S.line(trace(`M278 350 C278 374 280 388 286 ${398 + y}`), 4.4, 0.5);
  S.line(trace(`M234 ${406 + y} L258 ${436 + y} L286 ${398 + y}`), 3.6, 0.52);
  S.line(trace(`M234 ${406 + y} C240 440 252 470 258 498`), 4.4, 0.54);
  S.line(trace(`M286 ${398 + y} C286 432 274 468 264 498`), 4.4, 0.54);
  S.line(trace(`M286 ${398 + y} C302 406 308 418 310 ${430 + y} L288 ${440 + y}`), 3.6, 0.56);
  S.line(trace(`M234 ${406 + y} C222 414 217 426 216 ${438 + y} L238 ${446 + y}`), 3.6, 0.56);
}

/* ---------- the arm she leans on: elbow on the letters, her cheek in her palm ---------- */
function propArm(S: Sheet, chin: Pt, br: number) {
  S.id = 500;
  const W: Pt = [chin[0] + 66, chin[1] + 22],
    P: Pt = [398, 422 - br],
    E: Pt = [358, 477];
  const L = ([x, y]: Pt): Pt => {
    const [p, q] = rot(x, y, -0.2);
    return [W[0] + p, W[1] + q];
  };
  const a = sleeve(P, E, W, 28, 23, 17, [
    [360, 387 - br],
    [380, 389 - br],
  ]);
  S.mask(a.skin, 0.6);
  // a loose fist: the back of the hand, the knuckles her cheek rests on, the thumb along the jaw
  const back = through(
    [
      [16, 5],
      [23, -10],
      [28, -28],
      [26, -45],
      [15, -55],
      [2, -58],
      [-12, -56],
      [-23, -48],
      [-27, -34],
      [-24, -19],
      [-16, -7],
      [-14, 5],
    ],
    6,
  ).map(L);
  S.mask(back, 0.72);
  S.line(back, 4.2, 0.7);
  for (const [i, l] of (
    [
      [
        [13, -53],
        [10, -44],
        [11, -33],
      ],
      [
        [0, -56],
        [-3, -46],
        [-2, -35],
      ],
      [
        [-13, -54],
        [-15, -45],
        [-13, -36],
      ],
    ] as Pt[][]
  ).entries())
    S.line(through(l, 6).map(L), 3.3, 0.74 + i * 0.02);
  S.line(
    through(
      [
        [-25, -22],
        [-14, -27],
        [-2, -25],
        [3, -18],
      ],
      6,
    ).map(L),
    3.3,
    0.8,
  );
  const c = cuff(a, 18, 1),
    c2 = cuff(a, 18.5, 11);
  S.mask([...c, ...c2.slice().reverse()], 0.6);
  S.line(a.outer, 4.8, 0.6);
  S.line(a.inner, 4.6, 0.62);
  S.line(c, 4.1, 0.66);
  S.line(c2, 2.8, 0.68);
}

/* ---------- the hand that holds the pen; its point is at (-75, -87) from the wrist ---------- */
function penHand(S: Sheet, W: Pt, g: number, K: number) {
  S.id = 600;
  const H = ([x, y]: Pt): Pt => {
    const [p, q] = rot(x * K, y * K, g);
    return [W[0] + p, W[1] + q];
  };
  const pen = (s: number, k: number): Pt =>
    H([-75 + 0.757 * s - 0.653 * k, -87 + 0.653 * s + 0.757 * k]);
  const palm = through(
    [
      [-13, 4],
      [-17, -10],
      [-19, -24],
      [-17, -44],
      [-8, -58],
      [6, -62],
      [18, -58],
      [25, -46],
      [24, -28],
      [18, -10],
      [14, 4],
    ],
    6,
  ).map(H);
  S.mask(palm, 0.8);
  S.line(palm.slice(0, 16), 4.1, 0.8);
  S.line(palm.slice(-22, -2), 4.1, 0.8);
  [
    [20, -52, 25, 6.6, 97],
    [9, -58, 30, 7.2, 94],
    [-3, -59, 32, 7.4, 91],
  ].forEach(([x, y, l, r, q], i) => {
    const f = finger(x, y, l, r, q, 5, 0.9),
      arc: Pt[] = [];
    for (let k = 0; k <= 8; k++)
      arc.push([x - r * Math.cos((k / 8) * Math.PI), y - r * Math.sin((k / 8) * Math.PI)]);
    const loop = [...arc, ...f.line, arc[0]];
    S.mask(loop.map(H), 0.84);
    S.line(loop.map(H), 3.7, 0.82 + i * 0.02, "ink", 0, 1, 0.8);
  });
  S.mask([pen(11, -5.6), pen(64, -6.2), pen(64, 6.2), pen(11, 5.6)], 0.88, "blue");
  S.line(
    [pen(64, -6.2), pen(34, -6), pen(11, -5.6), pen(11, 5.6), pen(34, 6), pen(64, 6.2)],
    3.4,
    0.86,
    "ink",
    0,
    1,
    0.9,
  );
  S.mask([pen(11, -4), pen(1.5, -2.2), pen(-0.5, 0), pen(1.5, 2.2), pen(11, 4)], 0.88, "ink");
  const ix = finger(-13, -52, 36, 7.4, -158, -29, 0.86);
  S.mask(ix.line.map(H), 0.88);
  S.line(ix.line.map(H), 3.8, 0.88, "ink", 0, 1, 0.7);
  const th = finger(-12, -20, 40, 8.2, -133, 6, 0.82);
  S.mask(th.line.map(H), 0.88);
  S.line(th.line.slice(2, -2).map(H), 3.8, 0.9);
  S.line(
    through(
      [
        [-13, 5],
        [-15, -7],
        [-22, -19],
      ],
      5,
    ).map(H),
    4,
    0.9,
  );
}
