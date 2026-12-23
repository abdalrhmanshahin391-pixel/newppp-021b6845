// Emith at the very top of the home page, between «Meet» and «Uzywa Ultra»: she blows on the nose of
// a paper plane and throws it. It flies right round the words with a dashed blue trail while she looks
// for it, lands in her hair bun from behind, makes her laugh, and slides off into her hand.
// She is small there (about 100px), so she is drawn with a large head, few lines and a full pen.
import { head } from "./head.ts";
import { sleeve, cuff } from "./limbs.ts";
import {
  TAU,
  RAD,
  clamp,
  lerp,
  mix,
  smooth,
  bump,
  span,
  rot,
  dist,
  disc,
  through,
  sheet,
  type Film,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { track, spring, speed, type Curve, type Key } from "./time.ts";

/** Seconds from one throw to the next. */
const T = 12;
const THROW = 3.02,
  LAND = 6.5,
  SLIDE = 8.0,
  CAUGHT = 8.55;
const HEAD = 0.57;
const CHIN = -55;

/** How far the words reach on each side of her middle, in the drawing's units. */
export type Words = { left: number; right: number };
export type HeroFilm = Film & { fly: (words: Words) => void };

type Route = { L: number; at: (s: number) => Pt; points: Pt[] };
/** Once round the words: out of her hand, over the name, back under the line, and up behind her. */
export function route(from: Pt, to: Pt, { left, right }: Words): Route {
  const over = -78,
    under = 36,
    mid = (over + under) / 2,
    r = Math.min(right, from[0] + 420);
  const p = through(
    [
      from,
      [from[0] + 34, from[1] - 13],
      [lerp(from[0], r, 0.45), over - 14],
      [r - 30, over + 2],
      [r + 26, over + 22],
      [r + 40, mid],
      [r + 20, under - 14],
      [r - 34, under],
      [lerp(left, r, 0.55), under + 5],
      [lerp(left, r, 0.25), under + 3],
      [left + 34, under],
      [left - 18, under - 14],
      [left - 38, mid],
      [left - 22, over + 16],
      [left + 26, over - 14],
      [lerp(left, to[0], 0.7), to[1] + 14],
      to,
    ],
    14,
  );
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + dist(p[i], p[i - 1]));
  const L = at[at.length - 1];
  return {
    L,
    points: p,
    at: (s) => {
      const q = clamp(s, 0, L);
      let lo = 1,
        hi = p.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (at[m] < q) lo = m + 1;
        else hi = m;
      }
      return mix(p[lo - 1], p[lo], (q - at[lo - 1]) / (at[lo] - at[lo - 1] || 1));
    },
  };
}

/** thick: a fuller pen where she is drawn smaller. */
export function planeFilm(thick = 1): HeroFilm {
  const k = thick;
  const sp = (keys: Key[], hz: number, d: number): Curve => spring(T, track(T, keys), hz, d);
  /* the hand with the plane, from the middle of the desk's edge */
  const HANDS: [number, number, number][] = [
    [0, 72, -58],
    [1.75, 72, -58],
    [2.0, 60, -66],
    [2.4, 60, -66],
    [2.62, 52, -84],
    [2.86, 48, -88],
    [3.0, 92, -92],
    [3.16, 102, -74],
    [3.6, 86, -52],
    [4.55, 78, -50],
    [4.85, 58, -117],
    [6.42, 58, -117],
    [6.62, 76, -96],
    [7.1, 72, -56],
    [7.9, 72, -56],
    [8.3, 76, -74],
    [8.55, 74, -64],
    [8.75, 72, -54],
    [9.2, 72, -60],
    [9.7, 72, -58],
  ];
  const hx = sp(
      HANDS.map((h): Key => [h[0], h[1]]),
      4.6,
      0.72,
    ),
    hy = sp(
      HANDS.map((h): Key => [h[0], h[2]]),
      4.6,
      0.72,
    );
  /* 1 while the hand shades her eyes */
  const shade = track(T, [
    [0, 0],
    [4.55, 0],
    [4.85, 1],
    [6.42, 1],
    [6.6, 0],
  ]);
  const roll = sp(
    [
      [0, -3],
      [0.9, 3],
      [1.7, 2],
      [2.1, 5],
      [2.6, -7],
      [2.9, -8],
      [3.1, 8],
      [3.7, 4],
      [4.4, 7],
      [5.0, 3],
      [5.6, -4],
      [6.2, 4],
      [6.48, 4],
      [6.56, 12],
      [6.9, -3],
      [7.7, -4],
      [8.0, 15],
      [8.45, 12],
      [8.9, -5],
      [10, -5],
      [11, 1],
    ],
    2.1,
    0.5,
  );
  const lean = sp(
    [
      [0, 0],
      [2.3, 0],
      [2.8, -5],
      [3.05, 9],
      [3.6, 3],
      [4.4, 6],
      [5.4, 0],
      [6.5, 0],
      [6.6, 4],
      [7, 0],
    ],
    2.6,
    0.55,
  );
  const yaw = sp(
    [
      [0, 0],
      [1.7, 0],
      [1.95, 0.55],
      [2.8, 0.5],
      [3.2, 0.75],
      [4.5, 0.85],
      [5.0, 0.8],
      [5.45, 0.2],
      [5.75, 0.1],
      [6.0, 0.7],
      [6.5, 0.7],
      [6.75, 0],
      [7.9, 0],
      [8.2, 0.5],
      [8.6, 0.4],
      [8.9, 0],
    ],
    3,
    0.65,
  );
  const pitch = sp(
    [
      [0, 0],
      [2.6, 0],
      [3.2, -0.45],
      [3.9, -0.1],
      [4.4, 0.5],
      [5, 0.1],
      [6.48, 0],
      [6.55, 0.7],
      [6.8, -0.3],
      [7.3, 0],
    ],
    3,
    0.6,
  );
  const lookX = track(T, [
      [0, 0],
      [1.6, 0],
      [1.72, 0.9],
      [2.9, 0.9],
      [3.2, 0.9],
      [4.9, 0.9],
      [5.15, 0.9],
      [5.3, -0.8],
      [5.75, -0.8],
      [5.9, 0.9],
      [6.5, 0.9],
      [6.62, -0.6],
      [7.1, -0.6],
      [7.2, 0],
      [7.95, 0],
      [8.1, 0.8],
      [8.7, 0.8],
      [8.85, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [1.6, 0],
      [1.72, 0.1],
      [2.9, 0],
      [3.3, -0.5],
      [3.9, 0],
      [4.3, 0.75],
      [4.8, 0.6],
      [5.2, 0],
      [6.5, 0],
      [6.62, -0.95],
      [7.1, -0.95],
      [7.2, 0],
      [8.0, 0],
      [8.15, 0.3],
      [8.7, 0.3],
      [8.85, 0],
    ]);
  const brow = sp(
    [
      [0, 2],
      [1.8, 3],
      [2.8, 0],
      [3.1, 7],
      [4.2, 5],
      [4.9, 2],
      [5.4, 6],
      [6.45, 5],
      [6.6, 13],
      [7.0, 11],
      [7.3, 5],
      [9.4, 3],
    ],
    4.4,
    0.6,
  );
  const open = sp(
    [
      [0, 0],
      [2.95, 0],
      [3.08, 0.75],
      [3.8, 0.55],
      [4.3, 0.1],
      [4.6, 0],
      [7.05, 0],
      [7.2, 1],
      [8.0, 0.9],
      [8.7, 0.75],
      [9.2, 0.3],
      [9.6, 0],
    ],
    5,
    0.7,
  );
  const hit = (t: number) => bump(t, LAND - 0.02, 0.3);
  const bunX = spring(T, (t) => -roll(t - 0.02) * 0.8 + 16 * hit(t), 2.7, 0.26),
    bunY = spring(T, (t) => clamp(speed(pitch, t) * 2, -8, 8) + 14 * hit(t), 3.1, 0.28);

  const chin = (t: number): Pt => {
    const br = Math.sin((t * TAU) / 3);
    const laugh = span(t, 7.1, 8, 0.12) * Math.sin(t * TAU * 4.2) * 1.2;
    return [lean(t) * 1.25 + roll(t) * 0.25, CHIN + br * 0.8 + laugh + 3 * hit(t)];
  };
  /** A point of the head's own drawing, where it is on the page at t; for the plane in her bun. */
  const inHair = (t: number, x: number, y: number): Pt => {
    const c = chin(t),
      [u, v] = rot(
        (x - 192 + bunX(t) * 0.7 - 11 * yaw(t)) * HEAD,
        (y - 300 + bunY(t) - 9 * pitch(t)) * HEAD,
        roll(t) * RAD,
      );
    return [c[0] + u, c[1] + v];
  };
  const wrist = (t: number): Pt => [hx(t) + lean(t) * 0.5, hy(t)];
  /** The way the fist points: up and a little out, more forward as she lets go. */
  const fistTurn = (t: number) =>
    (10 + 34 * bump(t, 2.92, 0.5) - 14 * span(t, 2.55, 2.9, 0.12)) * (1 - shade(t)) * RAD -
    80 * RAD * shade(t);
  const held = (t: number): [Pt, number] => {
    const [u, v] = rot(4, -31, fistTurn(t)),
      w = wrist(t),
      nose = lerp(-16, 4, span(t, 1.85, 2.5, 0.2)) - 12 * span(t, 2.55, 2.95, 0.12);
    return [[w[0] + u, w[1] + v], nose * RAD];
  };
  const perch = (t: number): [Pt, number] => [inHair(t, 118, 62), (18 + roll(t)) * RAD];

  let words: Words = { left: -210, right: 370 };
  let way = route(held(THROW)[0], perch(LAND)[0], words);
  /* quick out of the hand, a long glide, and a last hurry into her hair */
  const far = track(T, [
    [0, 0],
    [THROW, 0],
    [THROW + 0.5, 0.17],
    [THROW + 1.75, 0.52],
    [THROW + 2.9, 0.82],
    [LAND, 1],
    [T - 0.01, 1],
  ]);
  const flown = (t: number) => (t <= THROW ? 0 : t >= LAND ? way.L : clamp(far(t)) * way.L);

  /** Where the plane is, which way it points, and how flat it looks as it turns over. */
  const planeAt = (t: number): [Pt, number, number] => {
    if (t < THROW || t >= CAUGHT) {
      const [p, a] = held(t);
      return [p, a, 1];
    }
    if (t < LAND) {
      const s = flown(t),
        a = way.at(s - 5),
        b = way.at(s + 5),
        g = Math.atan2(b[1] - a[1], b[0] - a[0]),
        c = Math.cos(g);
      const [, last] = perch(LAND),
        end = smooth((t - LAND + 0.12) / 0.12);
      return [
        way.at(s),
        lerp(g, last, Math.abs(g) < 1.6 ? end : 0),
        Math.sign(c || 1) * Math.max(0.3, Math.abs(c) ** 0.7),
      ];
    }
    const [p, a] = perch(Math.min(t, SLIDE + 0.12));
    if (t < SLIDE) return [p, a, 1];
    const u = (t - SLIDE) / (CAUGHT - SLIDE),
      [q, b] = held(t),
      e = smooth(u);
    return [
      [lerp(p[0], q[0], e), lerp(p[1], q[1], u * u) - 34 * Math.sin(Math.PI * u) * (1 - u)],
      lerp(a, b, e) + 0.35 * Math.sin(Math.PI * u),
      1,
    ];
  };

  function drawPlane(S: Sheet, t: number, o: number) {
    const [p, g, flat] = planeAt(t);
    const at = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x, y * flat, g);
      return [p[0] + u, p[1] + v];
    };
    S.id = 900;
    // two wings on one fold: the far one white, the near one blue
    const far: Pt[] = [
        [28, 0],
        [-20, -22],
        [-10, -2],
      ],
      near: Pt[] = [
        [28, 0],
        [-10, -2],
        [-18, 16],
      ];
    for (const [wing, fill] of [
      [far, "bg"],
      [near, "blue"],
    ] as const) {
      S.mask(wing.map(at), o, fill);
      S.line([...wing, wing[0]].map(at), 3.3 * k, o, "ink", 0, 1, 0.9);
    }
  }

  /** The dashes stay where the plane drew them, and go out one after another. */
  function trail(S: Sheet, t: number) {
    if (t < THROW || t > LAND + 1.5) return;
    const STEP = 21,
      DASH = 11,
      now = flown(t);
    for (let i = 1; i * STEP + DASH < Math.min(now - 26, way.L - 34); i++) {
      const s = i * STEP;
      // how long ago the plane passed: the far curve, read backwards
      let lo = THROW,
        hi = Math.min(t, LAND);
      for (let n = 0; n < 9; n++) {
        const m = (lo + hi) / 2;
        if (flown(m) < s) lo = m;
        else hi = m;
      }
      const age = t - lo,
        life = clamp((1.45 - age) / 0.75);
      if (life <= 0.02) continue;
      S.id = 1000 + i * 2;
      S.line(
        [way.at(s), way.at(s + DASH / 2), way.at(s + DASH)],
        3.9 * k * life,
        0,
        "blue",
        0,
        1,
        0.85,
      );
    }
  }

  function scene(time: number, seed = 0, intro = 1) {
    const t = ((time % T) + T) % T,
      S = sheet(seed, intro, 0.5),
      br = Math.sin((t * TAU) / 3),
      ln = lean(t);
    trail(S, t);

    // jacket: it runs down behind the desk
    const B = (x: number, y: number): Pt => [
      x + ln * clamp((-y + 4) / 46),
      y - br * 0.7 * clamp(-y / 40),
    ];
    const side = (s: number): Pt[] => [
      B(s * 9, -47),
      B(s * 18, -43),
      B(s * 30, -37),
      B(s * 36, -26),
      B(s * 35, -10),
      B(s * 36, 0),
    ];
    S.mask([...through(side(-1), 5), ...through(side(1), 5).reverse()], 0.2);
    S.mask([B(-8.5, -66), B(-9, -46), B(9, -46), B(8.5, -66)], 0.2);
    S.id = 100;
    for (const s of [-1, 1]) {
      S.line([B(s * 8.5, -62), B(s * 8.5, -54), B(s * 9, -46)], 3.7 * k, 0.2);
      S.line([B(s * 9, -46), B(s * 4, -39), B(0, -33)], 2.9 * k, 0.24);
      S.line(through([B(s * 17, -43), B(s * 11, -22), B(s * 4, 0)], 7), 3.7 * k, 0.26);
      S.line(through(side(s).slice(1), 6), 3.9 * k, 0.22);
    }

    // the arm that lies on the desk, across the front of her
    {
      S.id = 200;
      const P = B(-29, -32),
        E: Pt = [-52, -11],
        W: Pt = [-8 + ln * 0.3, -9.5],
        a = sleeve(P, E, W, 13, 11.5, 9.5, [B(-17, -43), B(-26, -40)], -1);
      S.mask(a.skin, 0.36);
      S.line(a.outer, 3.8 * k, 0.36);
      S.line(a.inner, 3.7 * k, 0.38);
      const M = ([x, y]: Pt): Pt => [W[0] + x, W[1] + y];
      const palm = through(
        [
          [0, -9],
          [9, -10.5],
          [19, -8.5],
          [25, -3.5],
          [25.5, 3],
          [20, 8],
          [8, 9],
          [0, 9],
        ],
        5,
      );
      S.mask(palm.map(M), 0.42);
      S.line(palm.map(M), 3.5 * k, 0.42);
      S.line(
        (
          [
            [24, -1.5],
            [18, -1.5],
            [13, -1],
          ] as Pt[]
        ).map(M),
        2.4 * k,
        0.46,
      );
      const c = cuff(a, 10.5, 0),
        c2 = cuff(a, 10.8, 6.5);
      S.mask([...c, ...c2.slice().reverse()], 0.42);
      S.line(a.outer.slice(-12), 3.8 * k, 0.42, "ink", 0, 1, 1);
      S.line(a.inFore.slice(-9), 3.7 * k, 0.42, "ink", 0, 1, 1);
      S.line(c, 3.3 * k, 0.44);
    }

    // the desk: one line, on the same line as the words
    S.id = 250;
    S.line(
      through(
        [
          [-86, 0.6],
          [-30, 0],
          [32, 0.8],
          [92, 0],
        ],
        10,
      ),
      5.2 * k,
      0,
      "ink",
      0,
      1,
      0.8,
    );

    const late = shade(t) > 0.02 || (t > 2.5 && t < 2.98) || (t > 6.4 && t < 6.75);
    const inFlight = t >= THROW && t < CAUGHT;
    if (!late) throwing(S, t, !inFlight);

    // her head
    const blink = Math.max(
      ...[0.75, 1.62, 3.72, 5.22, 5.84, 6.44, 8.08, 10.2, 11.3].map((a) => bump(t, a, 0.17)),
    );
    const glad = span(t, 7.12, 7.95, 0.12) + span(t, 8.62, 9.3, 0.12),
      wink = span(t, 9.7, 10.05, 0.09),
      puff = span(t, 2.02, 2.42, 0.08),
      oh = span(t, LAND + 0.03, 7.0, 0.06),
      seek = span(t, 4.7, 6.4, 0.2);
    const c = chin(t);
    S.id = 400;
    head(
      S,
      {
        x: c[0],
        y: c[1],
        s: HEAD,
        roll: roll(t),
        yaw: yaw(t),
        pitch: pitch(t),
        thick: 0.86 * k,
        band: 1.1,
        pupil: 7.6,
        bun: [bunX(t) * 0.7, bunY(t), bunX(t)],
        look: [lookX(t), lookY(t)],
        lid: [Math.max(blink, wink < 0.5 ? wink * 1.6 : 0), blink],
        joy: [Math.max(glad, wink), glad],
        brow: [brow(t), brow(t) + 3 * seek],
        frown: -0.35 * seek,
        wide: oh + 0.4 * span(t, 3.05, 4, 0.1),
        blush: Math.max(puff * 0.8, span(t, 6.9, 9.8, 0.3)),
        mouth: {
          o: Math.max(puff * 0.55, oh, 0.25 * seek),
          open: clamp(open(t)),
          w: 1.08,
          side: 0.6 * span(t, 2.45, 2.95, 0.1) + 0.7 * wink,
        },
      },
      0.3,
    );
    // her breath on the plane's nose
    if (puff > 0.05)
      for (const q of [-1, 0, 1]) {
        const u = clamp((t - 2.06 - Math.abs(q) * 0.05) / 0.36);
        if (u <= 0 || u >= 1) continue;
        S.id = 620 + q;
        const x = c[0] + 17 + 15 * u,
          y = c[1] - 24 + q * 6 * (0.7 + u);
        S.line(
          [
            [x, y],
            [x + 5, y + q * 0.9],
            [x + 10, y + q * 2],
          ],
          3.1 * k * Math.sin(u * Math.PI),
          0,
          "blue",
        );
      }
    if (late) throwing(S, t, !inFlight);
    if (inFlight) drawPlane(S, t, 0);
    // a few marks where it lands
    {
      const u = (t - LAND) / 0.42;
      if (u > 0 && u < 1) {
        const [p] = perch(t);
        [-150, -105, -60].forEach((a, i) => {
          const d = rot(1, 0, a * RAD),
            r0 = 24 + 9 * u,
            r1 = r0 + 10 * (1 - u) + 2;
          S.id = 640 + i;
          S.line(
            [
              [p[0] + d[0] * r0, p[1] + d[1] * r0],
              [p[0] + (d[0] * (r0 + r1)) / 2, p[1] + (d[1] * (r0 + r1)) / 2],
              [p[0] + d[0] * r1, p[1] + d[1] * r1],
            ],
            3.6 * k * (1 - u * 0.7),
            0,
            "blue",
          );
        });
      }
    }
    return S.layers;
  }

  /** The arm that throws, its hand, and the plane while she holds it. */
  function throwing(S: Sheet, t: number, holds: boolean) {
    const ln = lean(t),
      W = wrist(t),
      P: Pt = [30 + ln * 0.8, -31],
      l1 = 46,
      l2 = 50,
      d = clamp(dist(P, W), 18, l1 + l2 - 1),
      to = Math.atan2(W[1] - P[1], W[0] - P[0]),
      A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
      E: Pt = [
        P[0] + Math.cos(to + A) * l1,
        Math.min(P[1] + Math.sin(to + A) * l1, -12), // the elbow rests on the desk, never under it
      ];
    S.id = 300;
    const a = sleeve(
      P,
      E,
      W,
      13,
      12,
      10,
      [
        [17 + ln, -43],
        [26 + ln, -40],
      ],
      1,
    );
    if (holds) drawPlane(S, t, 0.8);
    S.id = 304;
    S.mask(a.skin, 0.5);
    S.line(a.outer, 3.8 * k, 0.5);
    S.line(a.inner, 3.7 * k, 0.52);
    const g = fistTurn(t),
      flat = shade(t);
    const M = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x * (0.96 - 0.34 * flat), y * (0.96 + 0.5 * flat), g);
      return [W[0] + u, W[1] + v];
    };
    const body = through(
      [
        [-8.5, 3],
        [-10.5, -6],
        [-12, -14],
        [-9.5, -22],
        [-2, -24.5],
        [6, -24],
        [12, -19.5],
        [12.5, -11],
        [9.5, -3],
        [8.5, 3],
      ],
      5,
    );
    S.mask(body.map(M), 0.6);
    S.line(body.map(M), 3.6 * k, 0.6);
    for (const [x, y0, y1] of [
      [-3.4, -23, -14],
      [4, -23, -14],
    ])
      S.line(
        (
          [
            [x, y0],
            [x + 0.5, (y0 + y1) / 2],
            [x, y1],
          ] as Pt[]
        ).map(M),
        2.4 * k,
        0.64,
      );
    const c = cuff(a, 10.6, 0),
      c2 = cuff(a, 10.8, 6.5);
    S.mask([...c, ...c2.slice().reverse()], 0.6);
    S.line(a.outer.slice(-12), 3.8 * k, 0.6, "ink", 0, 1, 1);
    S.line(a.inFore.slice(-9), 3.7 * k, 0.6, "ink", 0, 1, 1);
    S.line(c, 3.4 * k, 0.62);
    S.fill(disc(19 + ln * 0.6, -27, 3.4 * k), "blue", 0.7);
  }

  return {
    T,
    still: 0.4,
    box: [-90, -194, 186, 197],
    scene,
    fly(next) {
      if (Math.abs(next.left - words.left) < 1 && Math.abs(next.right - words.right) < 1) return;
      words = next;
      way = route(held(THROW)[0], perch(LAND)[0], words);
    },
  };
}
