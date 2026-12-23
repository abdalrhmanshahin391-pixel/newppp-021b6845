// A bunch of balloons with letters on them: she waves, they pull her up off her feet, she laughs,
// and they set her down again.
import { bust } from "./bust.ts";
import { head } from "./head.ts";
import { sleeve, cuff, finger } from "./limbs.ts";
import {
  TAU,
  RAD,
  LETTERS,
  clamp,
  lerp,
  mix,
  bump,
  span,
  rot,
  trace,
  through,
  sheet,
  star,
  type Fill,
  type Film,
  type Letter,
  type Pt,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

/* a balloon round 0,0, one unit = its half width; the knot is under it */
const SKIN = trace(
  "M0 -1.16 C0.66 -1.16 1 -0.66 1 -0.1 C1 0.52 0.5 0.98 0 1.2 C-0.5 0.98 -1 0.52 -1 -0.1 C-1 -0.66 -0.66 -1.16 0 -1.16",
  0.16,
);
const KNOT = trace("M-0.02 1.16 L-0.15 1.38 L0.15 1.38 L0.02 1.16", 0.1);
const SHINE = trace("M-0.66 -0.2 C-0.64 -0.52 -0.5 -0.74 -0.28 -0.86", 0.1);

export function balloonsFilm(): Film {
  const T = 10.4,
    S0 = 1.0,
    X = 262,
    Y = 338;
  const sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  /* how high the balloons have her */
  const rise = sp(
    [
      [0, 0],
      [2.35, 0],
      [2.5, 11],
      [2.75, 3],
      [3.0, 16],
      [3.9, 38],
      [5.0, 44],
      [6.2, 40],
      [7.3, 0],
      [7.5, -5],
      [7.8, 0],
    ],
    1.9,
    0.6,
  );
  const pull = sp(
    [
      [0, 0],
      [2.3, 0],
      [2.5, 1],
      [2.8, 0.55],
      [3.1, 1],
      [6.4, 0.9],
      [7.3, 0.1],
      [7.7, 0],
    ],
    2.4,
    0.5,
  );
  const sway = sp(
    [
      [0, 0],
      [2.4, 2],
      [3.4, 5],
      [4.4, -5],
      [5.4, 5],
      [6.4, -4],
      [7.4, 0],
    ],
    1.1,
    0.6,
  );
  const roll = sp(
    [
      [0, -5],
      [1.0, -7],
      [2.1, -3],
      [2.55, 7],
      [3.6, 5],
      [4.4, -5],
      [5.4, 5],
      [6.4, -4],
      [7.4, 2],
      [8.2, 5],
      [9.2, -5],
    ],
    1.7,
    0.5,
  );
  const yaw = sp(
    [
      [0, 0],
      [2.4, 0],
      [2.6, 0.65],
      [3.15, 0.6],
      [3.4, 0],
      [6.6, 0],
      [7.0, 0.1],
      [7.8, 0],
    ],
    3,
    0.65,
  );
  const pitch = sp(
    [
      [0, 0],
      [2.4, 0],
      [2.6, -0.6],
      [3.15, -0.6],
      [3.45, 0.55],
      [4.1, 0.5],
      [4.4, -0.15],
      [6.6, 0],
      [7.35, 0.5],
      [7.8, 0],
    ],
    3,
    0.6,
  );
  const lookX = track(T, [
      [0, 0],
      [2.42, 0],
      [2.52, 0.75],
      [3.2, 0.75],
      [3.32, -0.35],
      [4.1, -0.35],
      [4.2, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [2.42, 0],
      [2.52, -0.7],
      [3.2, -0.7],
      [3.32, 0.85],
      [4.1, 0.85],
      [4.2, 0],
    ]);
  const brow = sp(
    [
      [0, 3],
      [2.4, 3],
      [2.55, 10],
      [4.1, 9],
      [4.6, 4],
      [6.8, 4],
      [7.35, 9],
      [8, 3],
    ],
    4,
    0.6,
  );
  const open = sp(
    [
      [0, 0.75],
      [1.5, 0.6],
      [1.8, 0],
      [4.2, 0],
      [4.4, 1],
      [6.4, 0.85],
      [6.9, 0.3],
      [7.6, 0],
      [8.9, 0],
      [9.2, 0.75],
    ],
    5,
    0.7,
  );
  /* the free hand: 1 up and waving, 0 out to the side for balance */
  const wave = sp(
    [
      [0, 1],
      [2.35, 1],
      [2.8, 0.1],
      [4.2, 0],
      [6.6, 0.1],
      [7.7, 0.2],
      [8.5, 1],
    ],
    2,
    0.62,
  );
  const BEAT = (16 * TAU) / T, // her wave, a whole number of times in a loop
    slow = TAU / T;
  const swing = (t: number) =>
    15 * Math.sin((t + 0.1) * BEAT) * (span(t, -1, 1.75, 0.3) + span(t, 8.75, T + 1, 0.35)) +
    9 * Math.sin(t * TAU * 1.1) * span(t, 3, 6.6, 0.4);
  const bunX = spring(T, (t) => -roll(t - 0.02) * 1.0 - speed(sway, t) * 0.4, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(speed(rise, t) * 0.12, -10, 10), 3, 0.3);
  const drift = spring(T, (t) => -speed(sway, t) * 0.9 - roll(t) * 0.25, 1.0, 0.35);

  // where each floats from her fist, how big, its colour and its letter; the far ones first
  const BUNCH: [number, number, number, Fill, Fill, Letter][] = [
    [18, -240, 47, "mist", "ink", "ñ"],
    [-46, -174, 49, "blue", "white", "A"],
    [92, -182, 50, "blue", "white", "ع"],
    [24, -136, 50, "bg", "blue", "ö"],
  ];

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 0.95),
      br = Math.sin((t * TAU) / 2.6),
      laugh = span(t, 4.35, 6.3, 0.15),
      shake = laugh * Math.sin(t * TAU * 4.2) * 1.8,
      hi = rise(t),
      sw = sway(t),
      pl = pull(t);
    const bx = X + sw * 1.6,
      by = Y - hi + br * 1.1 + shake * 0.7;
    const B = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x * S0, y * S0, sw * 0.5 * RAD);
      return [bx + u, by + v];
    };

    // the fist that holds the strings
    const G: Pt = [bx + 188 + 6 * pl + sw, by + lerp(28, -20, pl) + br * 0.6];

    // the balloons, behind everything, each on its string
    BUNCH.forEach(([x, y, r, fill, mark, ch], i) => {
      const d = drift(t),
        cx = G[0] + x + d * (0.9 + 0.12 * i) * 1.6 + 4 * Math.sin(t * slow * 3 + i * 1.7),
        cy = G[1] + y + 5 * Math.sin(t * slow * 3 + i * 1.4) - 10 * pl + 8,
        a = (x * 0.09 + d * 0.8 + 3 * Math.sin(t * slow * 2 + i)) * RAD,
        z = 1 + 0.03 * Math.sin(t * slow * 5 + i * 2);
      const O = ([p, q]: Pt): Pt => {
        const [u, v] = rot((p * r) / z, q * r * z, a);
        return [cx + u, cy + v];
      };
      const end = O([0, 1.36]);
      S.id = 600 + i * 12;
      S.line(
        through(
          [end, mix(mix(end, G, 0.5), [G[0], end[1]], 0.25 * (1 - pl * 0.6)), [G[0], G[1] - 4]],
          9,
        ),
        2.6,
        0.3,
        "sky",
        0,
        1,
        0.9,
      );
      S.mask(KNOT.map(O), 0.2, fill);
      S.line(KNOT.map(O), 3.2, 0.2);
      S.mask(SKIN.map(O), 0.2, fill);

      S.line([...SKIN, SKIN[1]].map(O), 4.4, 0.2, "ink", 0, 1, 0.9);
      S.line(SHINE.map(O), 4, 0.4, fill === "blue" ? "white" : fill === "bg" ? "sky" : "white");
      for (const l of LETTERS[ch])
        S.line(
          l.map(([p, q]) => O([p * 0.047, q * 0.047])),
          6.6,
          0.5,
          mark,
        );
    });

    bust(S, B);

    // the arm with the strings
    {
      const P = B([80, 62]),
        W: Pt = [G[0] + 3, G[1] + 26],
        E: Pt = [lerp(bx + 176, bx + 158, pl), lerp(by + 158, by + 112, pl)];
      const a = sleeve(P, E, W, 31, 28, 19, [B([34, 22]), B([58, 31]), B([80, 45])]);
      S.mask(a.skin, 0.5);
      S.line(a.outer, 4.8, 0.5);
      S.line(a.inner, 4.6, 0.52);
      const Q = ([x, y]: Pt): Pt => {
        const [u, v] = rot(x, y, 0.06 + 0.04 * pl);
        return [G[0] + u, G[1] + v];
      };
      const back = through(
        [
          [-15, 27],
          [-19, 10],
          [-18, -12],
          [-8, -22],
          [10, -23],
          [22, -15],
          [25, 2],
          [22, 16],
          [19, 28],
        ],
        6,
      );
      S.mask(back.map(Q), 0.7);
      S.line(back.slice(0, 24).map(Q), 4.4, 0.7);
      // four fingers closed round the strings, the little one lowest
      [15, 4, -7, -18].forEach((y, i) => {
        const f = finger(17, y + 1, 32 - Math.abs(i - 2) * 2, 6.6, 183, 2, 0.95);
        S.mask([...f.line, [20, y + 8] as Pt, [20, y - 6] as Pt].map(Q), 0.75);
        S.line(f.line.slice(4, -4).map(Q), 3.6, 0.75 + i * 0.01);
      });
      const th = finger(10, -20, 31, 7, 152, -9, 0.9);
      S.mask(th.line.map(Q), 0.8);
      S.line(th.line.slice(2, -2).map(Q), 3.7, 0.8);
      S.line(back.slice(22).map(Q), 4.4, 0.7);
      const c = cuff(a, 20, 1),
        c2 = cuff(a, 20.5, 13);
      S.mask([...c, ...c2.slice().reverse()], 0.6);
      S.line(c, 4.3, 0.66);
      S.line(c2, 3, 0.68);
    }

    // the free arm: up and waving, or out to the side
    {
      const wv = wave(t),
        P = B([-80, 62]),
        E: Pt = [bx - lerp(143, 146, wv), by + lerp(128, 160, wv)],
        an = (lerp(-113, -100, wv) + swing(t) * lerp(0.6, 1, wv)) * RAD,
        W: Pt = [E[0] + Math.cos(an) * 104, E[1] + Math.sin(an) * 104];
      const a = sleeve(P, E, W, 31, 28, 19, [B([-34, 22]), B([-58, 31]), B([-80, 45])]);
      S.mask(a.skin, 0.5);
      S.line(a.outer, 4.8, 0.5);
      S.line(a.inner, 4.6, 0.52);
      const g = an + 90 * RAD + swing(t) * 0.35 * RAD,
        H = ([x, y]: Pt): Pt => {
          const [u, v] = rot(x, y, g);
          return [W[0] + u, W[1] + v];
        };
      // open hand, the palm to you: thumb on her head's side
      const flap = 5 * Math.sin(t * BEAT) * wv;
      (
        [
          [-17, -40, 30, 6.7, -113],
          [-6.5, -46, 37, 7.2, -99],
          [5.5, -47, 38, 7.3, -86],
          [17, -42, 34, 7.1, -72],
        ] as const
      ).forEach(([x, y, l, r, q], i) => {
        const f = finger(x, y, l, r, q + flap * (i - 1.5) * 0.3, (i - 1.5) * -2.5, 0.88);
        S.mask(f.line.map(H), 0.7);
        S.line(f.line.map(H), 3.9, 0.7 + i * 0.02);
      });
      const th = finger(17, -17, 36, 7.8, -36, -12, 0.86);
      S.mask(th.line.map(H), 0.74);
      S.line(th.line.map(H), 3.9, 0.74);
      const palm = through(
        [
          [-14, 6],
          [-20, -12],
          [-24, -32],
          [-22, -43],
          [-8, -49],
          [8, -50],
          [22, -44],
          [25, -34],
          [22, -22],
          [20, -10],
          [14, 6],
        ],
        6,
      );
      S.mask(palm.map(H), 0.72);
      S.line(
        through(
          [
            [-14, 6],
            [-20, -12],
            [-24.5, -32],
            [-23.5, -42],
          ],
          6,
        ).map(H),
        4.1,
        0.72,
      );
      S.line(
        through(
          [
            [24.5, -43],
            [25.5, -35],
            [23, -28],
          ],
          6,
        ).map(H),
        3.9,
        0.72,
      );
      S.line(
        through(
          [
            [21, -8],
            [17, -2],
            [14, 6],
          ],
          6,
        ).map(H),
        4.1,
        0.72,
      );
      S.line(
        through(
          [
            [12, -29],
            [4, -24],
            [1, -13],
          ],
          6,
        ).map(H),
        2.4,
        0.9,
      );
      const c = cuff(a, 20, 1),
        c2 = cuff(a, 20.5, 13);
      S.mask([...c, ...c2.slice().reverse()], 0.6);
      S.line(c, 4.3, 0.66);
      S.line(c2, 3, 0.68);
    }

    // her head
    const glad = span(t, 0.55, 1.5, 0.1) + span(t, 4.4, 6.2, 0.12),
      wink = span(t, 8.15, 8.65, 0.1),
      blink = Math.max(
        ...[0.4, 1.75, 2.48, 3.28, 4.16, 6.6, 7.36, 7.95, 9.5].map((a) => bump(t, a, 0.17)),
      );
    const N = B([0, 0]);
    head(S, {
      x: N[0],
      y: N[1] + pitch(t) * 3,
      s: S0,
      roll: roll(t),
      yaw: yaw(t),
      pitch: pitch(t),
      bun: [bunX(t) * 0.55, bunY(t), bunX(t) * 0.8],
      look: [lookX(t), lookY(t)],
      lid: [Math.max(blink, wink < 0.5 ? wink * 1.6 : 0), blink],
      joy: [Math.max(glad, wink), glad],
      brow: [brow(t), brow(t) - 4 * wink],
      wide: span(t, 2.45, 4.1, 0.1),
      blush: Math.min(1, span(t, 4.2, 7.4, 0.4) + span(t, 8.2, T + 1, 0.4) + span(t, -1, 1.6, 0.4)),
      mouth: {
        o: span(t, 2.45, 4.05, 0.08) * (0.75 + 0.2 * Math.sin(t * 7)),
        open: clamp(open(t) * (1 - 0.2 * laugh * (0.5 + 0.5 * Math.sin(t * TAU * 4.2)))),
        w: 1 + 0.14 * glad,
        side: 0.7 * span(t, 8.0, 8.8, 0.2),
      },
    });
    // little stars while she is up there
    (
      [
        [60, 96, 8],
        [150, 34, 6],
        [36, 196, 6],
        [596, 300, 7],
        [262, 0, 6],
      ] as const
    ).forEach(([x, y, r], i) => {
      const a = clamp((t - 4.2 - i * 0.08) / 0.4) * (1 - clamp((t - 6.6 - i * 0.06) / 0.4));
      star(S, x, y, r * a * (1 + 0.25 * Math.sin(t * 5 + i * 2)), t * 40 + i * 30, "sky");
    });
    return S.layers;
  }
  return { T, still: 1.0, box: [-14, -44, 656, 544], scene };
}
