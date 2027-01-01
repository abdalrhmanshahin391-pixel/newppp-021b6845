// Emith at the top of the home page. She stands, small and whole, in the first line between «Meet»
// and «Uzywa Ultra», waves, and drops down behind the headline onto Uzywa's big cube. She sits on it
// and says hello in one of the site's languages; it listens and answers; then she stands up and it
// bounces her back into her line, where the words make room for her again.
// Everything is worked out for a moment t, in her own units, from the place between the words.
import { head, type Pose } from "./head.ts";
import { sleeve, cuff } from "./limbs.ts";
import {
  TAU,
  RAD,
  bump,
  clamp,
  dist,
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
  type Layer,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { speed, spring, track, type Curve, type Key } from "./time.ts";

/** Her height standing, shoes to bun, in the drawing's units. */
export const TALL = 366;
/** Seconds of one visit, from her wave to her next wave. */
export const VISIT = 19;
/** She leaves the line, lands on the cube, leaves it, and is back between the words. */
export const LEAVE = 3.5,
  LAND = 4.25,
  LAUNCH = 13.05,
  HOME = 13.95;
/** The little hop before the big bounce. */
const HOP = 12.0,
  HOPPED = 12.5;
const SITS = 5.55,
  STANDS = 10.95;
/** When she speaks, and when the cube answers. */
export const SAYS: [number, number] = [6.35, 8.3];
export const ANSWERS: [number, number] = [8.35, 10.4];
export const HELLOS = ["Hallo!", "Bonjour!", "Hello!"] as const;

/** Where the cube is, in her units from the place between the words: her seat on it, and its box. */
export type Cube = { seat: Pt; left: number; top: number };

/* ---------- where she is ---------- */
/** A throw through the air: up by `rise` over the start, then down to the end, under one gravity. */
function flight(from: Pt, to: Pt, rise: number, u: number, aside = u): Pt {
  const up = Math.sqrt(Math.max(rise, 0)),
    down = Math.sqrt(Math.max(rise + to[1] - from[1], 0)),
    top = up / (up + down || 1);
  const y =
    u < top
      ? from[1] - rise * (1 - (1 - u / top) ** 2)
      : from[1] - rise + (rise + to[1] - from[1]) * ((u - top) / (1 - top)) ** 2;
  return [lerp(from[0], to[0], aside), y];
}
/** The ground under her shoes (or the seat under her) at t. */
export function ground(t: number, seat: Pt): Pt {
  if (t < LEAVE || t >= HOME) return [0, 0];
  // straight through the gap between the words, and over to the cube below them
  if (t < LAND) {
    const u = (t - LEAVE) / (LAND - LEAVE);
    return flight([0, 0], seat, 46, u, smooth((u - 0.6) / 0.4));
  }
  if (t >= LAUNCH) {
    const u = (t - LAUNCH) / (HOME - LAUNCH);
    return flight(seat, [0, 0], 62 + seat[1], u, smooth(u / 0.36));
  }
  if (t >= HOP && t < HOPPED) return flight(seat, seat, 58, (t - HOP) / (HOPPED - HOP));
  return seat;
}
/** 1 while the words stand apart for her, 0 while they are closed up; over 1 as she lands. */
export const room = (() => {
  const goal = track(VISIT, [
    [0, 1],
    [LEAVE + 0.44, 1],
    [LEAVE + 0.64, 0],
    [HOME - 0.8, 0],
    [HOME - 0.66, 1.1],
    [HOME - 0.1, 1],
  ]);
  const eased = spring(
    VISIT,
    (t) => goal(t) + 0.5 * bump(mod(t, VISIT), HOME - 0.01, 0.12),
    3.4,
    0.45,
  );
  return (t: number) => Math.max(-0.04, eased(t)); // closing up, the words never touch
})();
/** How far the cube is pressed down: 1 is her full weight coming down on it. */
export const press = (() => {
  const goal = (t: number) =>
    1.25 * bump(t, LAND - 0.01, 0.2) +
    0.28 * bump(t, SITS - 0.2, 0.3) +
    0.8 * bump(t, HOPPED - 0.01, 0.16) +
    0.75 * smooth((t - HOPPED - 0.1) / 0.28) * (t < LAUNCH - 0.02 ? 1 : 0) +
    0.1 * span(t, ANSWERS[0], ANSWERS[0] + 1, 0.1) * Math.sin(t * TAU * 3);
  return spring(VISIT, (t) => goal(mod(t, VISIT)), 3.6, 0.3);
})();
/** Her voice, 0 to 1, for the cube to listen to. */
export const voice = (t: number) =>
  span(t, SAYS[0], SAYS[0] + 0.85, 0.08) * (0.55 + 0.45 * Math.sin(t * TAU * 3.4));

/* ---------- writing: one-stroke letters, a small letter is 10 high ---------- */
const GLYPHS: Record<string, [number, string[]]> = {
  H: [13, ["M1 -16 L1 0", "M11 -16 L11 0", "M1 -8.4 L11 -8.4"]],
  B: [11.5, ["M1 0 L1 -16 C12 -17 11 -8.5 1.5 -8.6 C13.5 -9 13 0.6 1 0"]],
  a: [10.5, ["M8.4 -8 C4 -12 0 -8 0.6 -4 C1 0.8 6.5 1 8.4 -4 L8.6 -9.4 C8.2 -4 8.2 -1 9.6 0"]],
  l: [4.2, ["M1.4 -16.5 L1.4 -2.4 C1.5 -0.4 2.2 0 3.4 -0.2"]],
  o: [10.5, ["M5 -9.8 C-0.6 -9.8 -0.6 0.3 5 0.2 C10.4 0.2 10.2 -9.8 4.6 -9.8"]],
  e: [10, ["M0.8 -5 C4 -4.6 9 -5 8.8 -7 C8 -11.4 0.6 -10.4 0.6 -4.6 C0.6 1.2 6.6 1 9 -1.8"]],
  n: [9.8, ["M1 -9.6 L1 0", "M1 -5.6 C2.6 -10.6 8.4 -11 8.4 -5.6 L8.4 0"]],
  j: [5.4, ["M3.4 -9.6 L3.4 2.6 C3.3 5.6 0.4 5.8 -1 4.4", "M3.4 -14.2 L3.5 -13.6"]],
  u: [10, ["M1 -9.6 L1 -4 C1 1.4 7.6 1 8.4 -4 L8.4 -9.6 L8.6 0"]],
  r: [6.6, ["M1 -9.6 L1 0", "M1 -5.4 C2 -9 4.4 -10.4 6.4 -9.2"]],
  "!": [4, ["M1.6 -16.4 L1.6 -5", "M1.6 -0.6 L1.7 0"]],
};
const wide = (word: string) => [...word].reduce((w, ch) => w + GLYPHS[ch][0], 0);

/** A speech bubble with a word written in it. `tip` is where it points; it grows out of there. */
function bubble(
  S: Sheet,
  word: string,
  middle: Pt,
  tip: Pt,
  grown: number,
  written: number,
  k: number,
  colours: { paper: Fill; edge: Fill; pen: Fill },
) {
  if (grown < 0.03) return;
  const z = 3.5,
    w = (wide(word) * z) / 2 + 25,
    h = 45,
    at = ([x, y]: Pt): Pt => [
      lerp(tip[0], middle[0] + x, grown),
      lerp(tip[1], middle[1] + y, grown),
    ];
  // a rounded slab whose tail leaves the side nearest to whoever speaks
  const s = Math.sign(tip[0] - middle[0]) || 1,
    q = 0.55,
    ring: Pt[] = [];
  const n = 44;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU,
      c = Math.cos(a),
      d = Math.sin(a);
    ring.push([Math.sign(c) * Math.abs(c) ** q * w, Math.sign(d) * Math.abs(d) ** q * h]);
  }
  const root = (x: number): Pt => [s * w * x, h * 0.97];
  const tail: Pt[] = [root(0.78), [tip[0] - middle[0], tip[1] - middle[1]], root(0.3)];
  const cut = ring.filter(([x, y]) => !(y > h * 0.8 && s * x > w * 0.3 && s * x < w * 0.78));
  // start the outline just after the tail
  const from = cut.findIndex(([x, y], i) => {
    const [px, py] = cut[mod(i - 1, cut.length)];
    return y > h * 0.8 && py > h * 0.8 && Math.abs(x - px) > w * 0.35;
  });
  const open = [...cut.slice(Math.max(from, 0)), ...cut.slice(0, Math.max(from, 0))];
  const shape = s > 0 ? [...open, ...tail] : [...open, ...tail.reverse()];
  S.id = 800 + (colours.paper === "blue" ? 40 : 0);
  S.mask(shape.map(at), 0, colours.paper);
  S.line([...shape, shape[0], shape[1]].map(at), 4.6 * k, 0, colours.edge, 0, 1, 1);
  let x = (-wide(word) * z) / 2 + 1,
    done = 0;
  const count = word.length;
  [...word].forEach((ch, i) => {
    const [step, strokes] = GLYPHS[ch],
      u = clamp(written * count - done++);
    strokes.forEach((d, j) => {
      S.id = 810 + (colours.paper === "blue" ? 40 : 0) + i * 3 + j;
      const p = trace(d, 1.6).map(([a, b]): Pt => at([x + a * z, 24 + b * z]));
      S.line(p, 5 * k * grown, 0, colours.pen, 0, smooth(u), 0.9);
    });
    x += step * z;
  });
}

/* ---------- her body, from any pose ---------- */
export type Stance = {
  /** The middle of her hips, and the way her back leans (degrees). */
  hip: Pt;
  lean: number;
  stretch: number;
  /** Ankles; 0 = the shoe stands flat, 1 = it hangs along the shin. */
  feet: [Pt, Pt];
  hang: [number, number];
  /** Hands from the middle of the shoulders: outward and down. */
  hands: [Pt, Pt];
  /** An elbow's own place, from the same point, where a film moves that arm by its bones. */
  elbows?: [Pt | null, Pt | null];
  /** How open each hand is: 0 a fist, 1 fingers up. */
  open: [number, number];
  hem: number;
  /** 1 while she sits: the thighs point at you. */
  sit: number;
  breath: number;
  face: Omit<Pose, "x" | "y" | "s">;
};
const TORSO = 82,
  LEG = 58,
  ARM = 45,
  HEAD = 0.62;

/** Something in one hand (0 left, 1 right): drawn in front of her at the middle of her fist, which closes over it. */
export type Held = { hand: 0 | 1; draw: (grip: Pt) => void };
const FIST: Pt[] = [
  [-8, 3],
  [-11.5, -5],
  [-13, -14],
  [-10.5, -21.5],
  [-3.5, -24],
  [4, -24],
  [10.5, -21.5],
  [13, -14],
  [11.5, -5],
  [8, 3],
];
export function figure(S: Sheet, b: Stance, k: number, held?: Held) {
  const lean = b.lean * RAD,
    up = (x: number, y: number, f = 1): Pt => {
      const [u, v] = rot(x, y * b.stretch, lean * f);
      return [b.hip[0] + u, b.hip[1] + v];
    },
    Q = (x: number, y: number): Pt => {
      const p = up(x, y - TORSO);
      return [p[0], p[1] - b.breath];
    },
    he = (x: number, y: number) => up(x, y, 0.5);

  // legs: hips, knees out to the sides, blue shoes
  const legs = [-1, 1].map((s, i) => {
    const H = up(s * 12, lerp(0, -5, b.sit), 0.4),
      A = b.feet[i];
    let K: Pt;
    if (b.sit > 0.5) K = [b.hip[0] + s * 17, b.hip[1] + 9];
    else {
      const far = dist(H, A) || 1,
        d = Math.min(far, LEG * 2 - 0.5),
        bend = Math.sqrt(LEG * LEG - (d * d) / 4),
        dir: Pt = [(A[0] - H[0]) / far, (A[1] - H[1]) / far],
        n: Pt = s > 0 ? [dir[1], -dir[0]] : [-dir[1], dir[0]];
      K = [
        (H[0] + A[0]) / 2 + n[0] * bend * lerp(0.25, 0.7, clamp((112 - d) / 30)),
        (H[1] + A[1]) / 2 + n[1] * bend * lerp(0.25, 0.7, clamp((112 - d) / 30)),
      ];
    }
    const l = dist(K, A) || 1;
    return {
      s,
      A,
      K,
      dir: [(A[0] - K[0]) / l, (A[1] - K[1]) / l] as Pt,
      hang: b.hang[i],
      a: sleeve(H, K, A, 15, 13, 10.5, [up(s * 25, -14, 0.5), up(s * 27, 0, 0.45)], s),
    };
  });
  const leg = ({ s, A, K, dir, a, hang }: (typeof legs)[number]) => {
    S.id = 100 + s * 20;
    const turn = (Math.atan2(dir[1], dir[0]) - Math.PI / 2 + s * 0.35) * hang,
      F = ([x, y]: Pt): Pt => {
        const [u, v] = rot(s * x, y, turn);
        return [A[0] + u, A[1] + v];
      };
    const shoe = through(
      [
        [-10, -3],
        [-11.5, 6],
        [-10, 13.5],
        [2, 15],
        [16, 15],
        [25, 13.5],
        [25.5, 8],
        [18, 3],
        [10.5, -3],
      ],
      5,
    );
    S.mask(shoe.concat([[0, -8]]).map(F), 0.1, "blue");
    S.line(shoe.map(F), 3.4 * k, 0.1);
    if (b.sit > 0.5) {
      // the knee points at you: a round top, then the shin
      const n: Pt = [dir[1], -dir[0]],
        tube: Pt[] = [];
      for (const [f, r] of [
        [1, 10.5],
        [0.5, 12],
        [0.12, 13.6],
      ])
        tube.push([lerp(K[0], A[0], f) - n[0] * r, lerp(K[1], A[1], f) - n[1] * r]);
      for (let i = 1; i < 6; i++) {
        const [u, v] = rot(-n[0] * 14, -n[1] * 14, (i / 6) * Math.PI);
        tube.push([K[0] + u, K[1] + v]);
      }
      for (const [f, r] of [
        [0.12, 13.6],
        [0.5, 12],
        [1, 10.5],
      ])
        tube.push([lerp(K[0], A[0], f) + n[0] * r, lerp(K[1], A[1], f) + n[1] * r]);
      const line = through(tube, 5);
      S.mask(line, 0.16, "ink");
      S.line(line, 2.4 * k, 0.16);
    } else {
      S.mask([...a.outer, ...a.inner.slice().reverse()], 0.16, "ink");
      S.line(a.outer, 2.4 * k, 0.16);
      S.line(a.inner, 2.4 * k, 0.18);
    }
  };
  if (b.sit <= 0.5) legs.forEach(leg);

  // jacket: shoulders, waist, a hem that swings, the opening
  S.id = 200;
  const hm = b.hem,
    side = (s: number): Pt[] => [
      Q(s * 29, 21),
      up(s * 24.5, -46),
      he(s * 25.5, -20),
      he(s * (31 + hm), 13 - hm * 0.7),
    ],
    hem = (s: number): Pt[] => [he(s * (31 + hm), 13 - hm * 0.7), he(s * 17, 17), he(s * 3.6, 15)];
  S.mask(
    [
      Q(-16, 0),
      Q(-31, 7),
      ...through(side(-1), 5),
      ...through(hem(-1), 4),
      he(0, 6),
      ...through(hem(1), 4).reverse(),
      ...through(side(1), 5).reverse(),
      Q(31, 7),
      Q(16, 0),
    ],
    0.3,
  );
  S.mask([Q(-15, 1), Q(-9, 22), Q(-2.6, 42), Q(2.6, 42), Q(9, 22), Q(15, 1)], 0.3, "blue");
  S.mask([Q(-8, -20), Q(-8.5, -3), Q(-10, 1), Q(0, 12), Q(10, 1), Q(8.5, -3), Q(8, -20)], 0.3);
  for (const s of [-1, 1]) {
    S.line([Q(s * 8, -17), Q(s * 8, -9), Q(s * 8.5, -2)], 3.4 * k, 0.3);
    S.line([Q(s * 10, 1), Q(0, 12)], 2.4 * k, 0.32);
    S.line(through(side(s), 7), 3.8 * k, 0.32);
    S.line(through(hem(s), 6), 3.5 * k, 0.36);
    S.line(
      through([Q(s * 15, 1), Q(s * 9, 22), Q(s * 2.6, 42), he(s * 3, -18), he(s * 3.6, 15)], 7),
      3.5 * k,
      0.34,
    );
  }

  if (b.sit > 0.5) legs.forEach(leg);

  // arms: elbows hang down and out
  const arms = [-1, 1].map((s, i) => {
    const [x, y] = b.hands[i],
      P = Q(s * 28, 9),
      W0 = Q(s * x, y),
      own = b.elbows?.[i],
      far = dist(P, W0) || 1,
      d = clamp(far, 10, ARM * 2 - 0.5),
      W = far > d && !own ? mix(P, W0, d / far) : W0,
      dir: Pt = [(W0[0] - P[0]) / far, (W0[1] - P[1]) / far],
      n: Pt = [dir[1], -dir[0]],
      pole = n[0] * s * 0.7 + n[1] * 0.7,
      bend =
        Math.min(Math.sqrt(ARM * ARM - (d * d) / 4), 20 + d * 0.4) *
        Math.sign(pole) *
        smooth(Math.abs(pole) * 3),
      E: Pt = own
        ? Q(s * own[0], own[1])
        : [(P[0] + W[0]) / 2 + n[0] * bend, (P[1] + W[1]) / 2 + n[1] * bend];
    return {
      s,
      i,
      W,
      E,
      high: y < 2 && held?.hand !== i,
      a: sleeve(P, E, W, 12.5, 11.5, 9.5, [Q(s * 15, 1), Q(s * 25, 4)], s),
    };
  });
  const draw = (arm: (typeof arms)[number]) => {
    const { s, i, W, E, a } = arm;
    const g = Math.atan2(W[1] - E[1], W[0] - E[0]) + Math.PI / 2,
      M = ([x, y]: Pt): Pt => {
        const [u, v] = rot(s * x * 0.92, y * 0.92, g);
        return [W[0] + u, W[1] + v];
      },
      holds = held?.hand === i;
    if (holds) held.draw(M([0, -11]));
    S.id = 300 + s * 25;
    S.mask([...a.outer.slice(4), ...a.inner.slice(4).reverse()], 0.42);
    S.line(a.outer, 3.8 * k, 0.42);
    S.line(a.inner, 3.7 * k, 0.44);
    if (holds) {
      // a fist round it: the thumb on top, the fingers closed over the stems
      const fist = through(FIST, 5).map(M);
      S.mask(fist, 0.5);
      S.line(fist, 3.4 * k, 0.5);
      for (const x of [-3.4, 3.6]) S.line([M([x, -21]), M([x + 0.4, -12])], 2.4 * k, 0.52);
      S.line(cuff(a, 10.2, 0), 3.2 * k, 0.52);
      return;
    }
    const o = b.open[i];
    // a mitten that opens into four fingers
    const palm: Pt[] = through(
      [
        [-8, 3],
        [-10, -6],
        [lerp(-12, -18, o), lerp(-13, -15, o)],
        [lerp(-10, -15, o), lerp(-20, -21, o)],
        [lerp(-7, -8.5, o), lerp(-22, -16, o)],
        [lerp(-3, -6, o), lerp(-24, -34, o)],
        [lerp(3, 1, o), lerp(-24.5, -38, o)],
        [lerp(8, 7, o), lerp(-22.5, -36, o)],
        [lerp(12, 12, o), lerp(-18, -28, o)],
        [12, -10],
        [9.5, -3],
        [8, 3],
      ],
      5,
    );
    S.mask(palm.map(M), 0.5);
    S.line(palm.map(M), 3.4 * k, 0.5);
    const c = cuff(a, 10.2, 0);
    S.line(c, 3.2 * k, 0.52);
  };
  for (const arm of arms) if (arm.high) draw(arm);

  const neck = up(0, -TORSO - 12),
    chin: Pt = [lerp(Q(0, 0)[0], neck[0], 0.8), Q(0, -12)[1] - 1];
  S.id = 400;
  head(S, { ...b.face, x: chin[0], y: chin[1], s: HEAD }, 0.4);
  for (const arm of arms) if (!arm.high) draw(arm);
  return chin;
}

/* ---------- the visit ---------- */
export type Visit = {
  /** The picture at t seconds since she first came; `intro` 0 to 1 is how far she has drawn herself. */
  scene: (t: number, cube: Cube, seed?: number, intro?: number) => Layer[];
  still: number;
};

/** thick: a fuller pen where she is drawn smaller. */
export function visitFilm(thick = 1): Visit {
  const T = VISIT,
    k = thick;
  const sp = (keys: Key[], hz: number, d: number): Curve => spring(T, track(T, keys), hz, d);
  /* how deep her knees bend */
  const crouch = sp(
    [
      [0, 0],
      [3.02, 0],
      [3.3, 0.9],
      [3.44, 0.5],
      [LEAVE, -0.12],
      [LAND - 0.02, 0.1],
      [LAND + 0.1, 1],
      [LAND + 0.45, 0.25],
      [SITS - 0.5, 0.05],
      [STANDS + 0.35, 0.3],
      [STANDS + 0.6, 0],
      [HOP - 0.2, 0.55],
      [HOP, -0.1],
      [HOPPED, 0.1],
      [HOPPED + 0.14, 1.05],
      [LAUNCH - 0.12, 1.1],
      [LAUNCH, -0.15],
      [HOME - 0.02, 0.05],
      [HOME + 0.1, 0.95],
      [HOME + 0.45, 0],
    ],
    4.6,
    0.62,
  );
  const sit = sp(
    [
      [0, 0],
      [SITS - 0.45, 0],
      [SITS, 1],
      [STANDS, 1],
      [STANDS + 0.35, 0],
    ],
    3,
    0.8,
  );
  /* hands: [time, left out, left down, right out, right down] */
  const HANDS: [number, number, number, number, number][] = [
    [0, 33, 66, 37, 95],
    [0.55, 33, 66, 37, 95],
    [0.85, 33, 66, 80, -26],
    [2.05, 33, 66, 80, -26],
    [2.4, 36, 72, 40, 90],
    [3.0, 40, 84, 42, 88],
    [3.3, 52, 74, 52, 74],
    [3.5, 82, -20, 82, -20],
    [3.75, 84, -44, 84, -44],
    [4.2, 78, -20, 78, -20],
    [4.4, 80, 34, 80, 34],
    [4.62, 82, 6, 80, 30],
    [4.85, 80, 32, 82, 8],
    [5.1, 60, 60, 60, 60],
    [5.5, 42, 82, 42, 82],
    [6.15, 42, 82, 42, 82],
    [6.4, 42, 82, 52, 16],
    [6.9, 42, 82, 60, 6],
    [7.4, 42, 82, 52, 18],
    [8.2, 42, 82, 42, 82],
    [9.0, 42, 82, 42, 80],
    [9.35, 16, 40, 16, 40],
    [10.3, 16, 40, 16, 40],
    [10.8, 44, 82, 44, 82],
    [11.4, 40, 92, 40, 92],
    [HOP - 0.2, 52, 74, 52, 74],
    [HOP + 0.1, 72, 0, 72, 0],
    [HOPPED + 0.12, 50, 74, 50, 74],
    [LAUNCH - 0.1, 50, 78, 50, 78],
    [LAUNCH + 0.12, 62, -66, 62, -66],
    [HOME - 0.2, 68, -50, 68, -50],
    [HOME + 0.1, 80, 20, 80, 20],
    [HOME + 0.45, 84, -42, 84, -42],
    [HOME + 1.3, 84, -42, 84, -42],
    [HOME + 1.75, 34, 66, 37, 95],
    [HOME + 2.3, 33, 66, 37, 95],
  ];
  const hand = [1, 2, 3, 4].map((j) =>
    sp(
      HANDS.map((h): Key => [h[0], h[j]]),
      4.2,
      0.62,
    ),
  );
  const tilt = sp(
    [
      [0, 0],
      [1, 2],
      [2.2, -1],
      [LEAVE, 0],
      [LAND, 4],
      [4.6, -7],
      [4.9, 6],
      [5.3, 0],
      [6.4, 3],
      [7.6, -2],
      [8.6, -4],
      [9.6, 3],
      [10.4, -3],
      [11, 0],
      [LAUNCH + 0.3, -4],
      [HOME, 0],
      [HOME + 0.6, 4],
      [HOME + 1, -4],
      [HOME + 1.4, 3],
      [HOME + 1.9, 0],
      [17, -2],
    ],
    2,
    0.5,
  );
  const roll = sp(
    [
      [0, -3],
      [0.8, 5],
      [1.3, 1],
      [1.8, 6],
      [2.4, -3],
      [3, 2],
      [LEAVE + 0.2, -2],
      [LAND + 0.1, 3],
      [4.6, -6],
      [4.9, 6],
      [5.6, 0],
      [6.35, 6],
      [7.2, 9],
      [8.3, -8],
      [9.2, -6],
      [9.6, 6],
      [10.2, -4],
      [11, 0],
      [HOME, 0],
      [HOME + 0.5, 7],
      [HOME + 0.95, -6],
      [HOME + 1.4, 5],
      [16, -4],
      [17.4, 3],
    ],
    2,
    0.5,
  );
  const yaw = sp(
    [
      [0, 0],
      [2.4, 0],
      [2.6, 0.35],
      [3.3, 0.3],
      [3.6, 0],
      [5.7, 0],
      [6.2, 0.5],
      [7.9, 0.4],
      [8.3, -0.65],
      [9.3, -0.6],
      [9.6, 0],
      [HOME, 0],
      [15.8, 0],
      [16.1, 0.5],
      [16.9, 0.45],
      [17.2, 0],
    ],
    2.8,
    0.65,
  );
  const pitch = sp(
    [
      [0, 0],
      [2.4, 0],
      [2.65, 0.8],
      [3.3, 0.7],
      [LEAVE + 0.1, -0.4],
      [LAND + 0.1, 0.7],
      [4.6, 0.1],
      [6.3, -0.1],
      [8.2, 0],
      [8.45, 0.6],
      [9.3, 0.5],
      [9.6, -0.1],
      [HOPPED + 0.2, 0.5],
      [LAUNCH + 0.1, -0.7],
      [HOME, 0.4],
      [HOME + 0.4, -0.2],
      [HOME + 1.4, 0],
    ],
    2.8,
    0.6,
  );
  const lookX = track(T, [
      [0, 0],
      [2.4, 0],
      [2.55, 0.4],
      [3.4, 0.4],
      [3.5, 0],
      [5.6, 0],
      [5.8, 0.9],
      [6.2, 0.9],
      [6.3, 0.2],
      [8.2, 0.2],
      [8.35, -0.9],
      [9.3, -0.8],
      [9.5, 0],
      [15.9, 0],
      [16.0, 0.85],
      [16.9, 0.85],
      [17.05, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [2.4, 0],
      [2.55, 0.95],
      [3.4, 0.95],
      [3.6, 0.5],
      [4.4, 0.7],
      [4.9, 0],
      [8.2, 0],
      [8.35, 0.8],
      [9.3, 0.7],
      [9.5, 0],
      [HOPPED, 0.6],
      [LAUNCH, -0.6],
      [HOME, 0],
    ]);
  const brow = sp(
    [
      [0, 2],
      [0.8, 5],
      [2.3, 2],
      [2.6, 8],
      [3.4, 6],
      [LEAVE + 0.2, 10],
      [4.6, 9],
      [5.3, 3],
      [6.4, 6],
      [8.3, 9],
      [9.4, 4],
      [LAUNCH, 9],
      [HOME + 0.5, 5],
      [16, 3],
    ],
    4,
    0.6,
  );
  const grin = sp(
    [
      [0, 0],
      [0.7, 0],
      [0.9, 0.8],
      [2.0, 0.7],
      [2.3, 0],
      [LEAVE - 0.05, 0],
      [LEAVE + 0.1, 0.9],
      [LAND, 0.6],
      [5.2, 0.4],
      [5.5, 0],
      [9.2, 0],
      [9.4, 1],
      [10.3, 0.8],
      [10.7, 0.2],
      [HOP, 0.6],
      [LAUNCH + 0.1, 1],
      [HOME + 1.3, 0.9],
      [HOME + 1.7, 0],
    ],
    5,
    0.7,
  );
  const height = (t: number) => ground(mod(t, T), [0, 600])[1] + 40 * crouch(t);
  const bunX = spring(T, (t) => -roll(t - 0.02) * 0.8, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(-speed(height, t, 0.03) * 0.022, -20, 20), 3.1, 0.28),
    hem = spring(T, (t) => clamp(speed(height, t, 0.03) * 0.012, -4, 9), 3, 0.35);
  const airs: [number, number][] = [
    [LEAVE, LAND],
    [HOP, HOPPED],
    [LAUNCH, HOME],
  ];

  function scene(time: number, cube: Cube, seed = 0, intro = 1) {
    const t = mod(time, T),
      turn = Math.floor(time / T),
      S = sheet(seed, intro, 0.5),
      word = HELLOS[mod(turn, HELLOS.length)],
      root = ground(t, cube.seat),
      down = crouch(t),
      seated = clamp(sit(t), -0.05, 1.05),
      idle = Math.sin((t * TAU) / (T / 7)),
      air = Math.max(
        ...airs.map(([a, b]) => smooth((t - a) / 0.09) * (1 - smooth((t - b + 0.08) / 0.08))),
      );
    // on the ground
    const hipUp = lerp(130 - 46 * down, 13, seated),
      swing = (s: number) =>
        Math.sin(t * TAU * 0.72 + (s > 0 ? 0 : 2.5)) * span(t, SITS, STANDS - 0.3, 0.4),
      hip: Pt = [root[0] + tilt(t) * 0.4, root[1] - hipUp + idle * 0.5];
    const flying = t >= LEAVE && t < LAND,
      foot = (s: number): Pt => {
        const stand: Pt = [root[0] + s * lerp(15, 20, clamp(down)), root[1] - 15],
          hang: Pt = [root[0] + s * 18 + 10 * swing(s), root[1] + 47 - 9 * Math.abs(swing(s))],
          free: Pt =
            s > 0 === flying
              ? [hip[0] + s * 34, hip[1] + 74] // one knee up
              : [hip[0] + s * 13, hip[1] + 109];
        // sitting down, the shoes swing out over the edge
        const seatK = smooth(clamp(seated)),
          base = mix(stand, hang, seatK);
        return mix(base, free, air);
      };
    const talk = span(t, SAYS[0], SAYS[0] + 0.85, 0.08),
      wave = span(t, 0.95, 2.0, 0.15) * Math.sin(t * TAU * 2.1) * 13,
      clap = span(t, 9.45, 10.25, 0.1) * Math.sin(t * TAU * 3.2) * 9,
      cheer = span(t, HOME + 0.4, HOME + 1.3, 0.1) * Math.sin(t * TAU * 2.4) * 7;
    const blink = Math.max(
        ...[0.35, 2.36, 2.95, 4.3, 5.7, 8.28, 10.6, 11.6, 15.4, 15.95, 17.0, 18.1].map((a) =>
          bump(t, a, 0.17),
        ),
      ),
      glad =
        span(t, 1.0, 1.95, 0.12) +
        span(t, 9.42, 10.3, 0.12) +
        span(t, LAUNCH + 0.15, HOME - 0.05, 0.08) +
        span(t, HOME + 0.4, HOME + 1.35, 0.1),
      wink = span(t, 17.35, 17.75, 0.09);
    const chin = figure(
      S,
      {
        hip,
        lean: tilt(t),
        stretch: 1 - 0.05 * clamp(down) + 0.05 * air,
        feet: [foot(-1), foot(1)],
        hang: [
          Math.max(air, 0.8 * clamp(seated)) * (seated > 0.5 ? 0.5 + 0.5 * Math.abs(swing(-1)) : 1),
          Math.max(air, 0.8 * clamp(seated)) * (seated > 0.5 ? 0.5 + 0.5 * Math.abs(swing(1)) : 1),
        ],
        hands: [
          [hand[0](t) + clap, hand[1](t) + cheer],
          [hand[2](t) + wave + clap, hand[3](t) - cheer],
        ],
        open: [
          Math.max(air, span(t, LAND, 5.0, 0.1), span(t, HOME + 0.3, HOME + 1.4, 0.12)),
          Math.max(
            air,
            span(t, 0.8, 2.1, 0.12),
            span(t, LAND, 5.0, 0.1),
            span(t, 6.35, 7.6, 0.12),
            span(t, HOME + 0.3, HOME + 1.4, 0.12),
          ),
        ],
        hem: hem(t),
        sit: seated,
        breath: 0.7 * idle,
        face: {
          roll: roll(t) + tilt(t) * 0.5,
          yaw: yaw(t),
          pitch: pitch(t),
          thick: 0.84 * k,
          band: 1.15,
          pupil: 8,
          bun: [bunX(t) * 0.7, bunY(t), bunX(t)],
          look: [lookX(t), lookY(t)],
          lid: [Math.max(blink, wink < 0.5 ? wink * 1.6 : 0), blink],
          joy: [Math.max(glad, wink), glad],
          brow: [brow(t), brow(t)],
          wide: span(t, LEAVE + 0.1, 4.9, 0.1),
          blush: span(t, 9.3, 10.9, 0.3) + span(t, HOME + 0.3, HOME + 2, 0.3),
          mouth: {
            open: clamp(Math.max(grin(t), talk * (0.55 + 0.45 * Math.sin(t * TAU * 3.4)))),
            w: 1.1,
            side: 0.6 * wink,
          },
        },
      },
      k,
    );
    // the two of them talk
    const pop = (at: [number, number], n: number) => {
      const u = clamp((t - at[0]) / 0.32),
        out = clamp((t - at[1] - 0.1 * n) / 0.18);
      return (u < 1 ? 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 : 1) * (1 - out * out);
    };
    if (t > SAYS[0] && t < ANSWERS[1] + 0.4) {
      const tip: Pt = [chin[0] + 64, chin[1] - 34],
        w = wide(word) * 1.75 + 25;
      bubble(
        S,
        word,
        [chin[0] + 56 + w, chin[1] - 112 + 2 * Math.sin(t * 2.2)],
        tip,
        pop([SAYS[0], ANSWERS[1] - 0.15], 0),
        clamp((t - SAYS[0] - 0.12) / 0.75),
        k,
        { paper: "bg", edge: "ink", pen: "ink" },
      );
      if (t > ANSWERS[0])
        bubble(
          S,
          word,
          [cube.left - 22 - w * 0.62, cube.top + 16 + 2 * Math.sin(t * 2.2 + 2)],
          [cube.left + 4, cube.top + 92],
          pop([ANSWERS[0], ANSWERS[1]], 1),
          clamp((t - ANSWERS[0] - 0.12) / 0.7),
          k,
          { paper: "blue", edge: "blue", pen: "white" },
        );
    }
    return S.layers;
  }
  return { scene, still: 1.32 };
}
