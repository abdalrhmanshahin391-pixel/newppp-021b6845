// A big hot mug: she takes a sip, the steam covers her glasses, and she waits, blind, until they
// clear and she finds you still there.
import { bust } from "./bust.ts";
import { head } from "./head.ts";
import { sleeve, cuff, finger } from "./limbs.ts";
import {
  TAU,
  RAD,
  clamp,
  lerp,
  bump,
  span,
  rot,
  mod,
  disc,
  poly,
  through,
  trace,
  sheet,
  letter,
  type Film,
  type Letter,
  type Pt,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

const SMILE = trace("M-14 -5 C-15 22 15 22 14 -5", 2.5);

export function mugFilm(): Film {
  const T = 11,
    S0 = 1.1,
    X = 310,
    Y = 296;
  const sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  /* the mug: 0 in front of her, 1 at her lips, <0 held out to you */
  const sip = sp(
    [
      [0, 0],
      [1.75, 0],
      [1.95, -0.08],
      [2.6, 1],
      [3.95, 1],
      [4.5, 0],
      [8.1, 0],
      [8.45, -0.42],
      [9.2, -0.42],
      [9.7, 0],
    ],
    2.1,
    0.72,
  );
  /* how far it leans: + you see the coffee, - you see the bottom */
  const lean = sp(
    [
      [0, 0.2],
      [2.2, 0.2],
      [2.75, -0.12],
      [3.3, -0.4],
      [3.85, -0.34],
      [4.35, 0.2],
      [8.1, 0.2],
      [8.5, 0.1],
      [9.2, 0.1],
      [9.8, 0.2],
    ],
    2.4,
    0.7,
  );
  const fog = track(T, [
    [0, 0],
    [2.7, 0],
    [3.7, 1],
    [5.95, 1],
    [6.35, 0.52],
    [6.75, 0.5],
    [7.2, 0],
  ]);
  const roll = sp(
    [
      [0, -2],
      [0.9, 3],
      [1.7, 2],
      [2.6, 0],
      [3.9, 0],
      [4.6, -5],
      [5.3, 6],
      [5.9, 0],
      [6.7, 0],
      [7.2, 4],
      [8.2, -5],
      [9.3, -5],
      [10.2, -1],
    ],
    1.7,
    0.5,
  );
  const yaw = sp(
    [
      [0, 0],
      [4.4, 0],
      [4.75, -0.6],
      [5.05, -0.55],
      [5.4, 0.6],
      [5.75, 0.5],
      [6.05, 0],
    ],
    2.6,
    0.65,
  );
  const pitch = sp(
    [
      [0, 0],
      [0.75, 0],
      [1.0, 0.55],
      [1.6, 0.5],
      [2.5, 0.2],
      [3.0, -0.35],
      [3.8, -0.4],
      [4.4, 0],
      [6.2, -0.1],
      [6.75, -0.1],
      [7.1, 0],
    ],
    2.6,
    0.65,
  );
  const lookY = track(T, [
    [0, 0],
    [0.72, 0],
    [0.86, 0.8],
    [1.55, 0.8],
    [1.7, 0],
  ]);
  const shut = track(T, [
    [0, 0],
    [2.35, 0],
    [2.65, 1],
    [4.05, 1],
    [4.2, 0],
  ]);
  const brow = sp(
    [
      [0, 2],
      [0.9, 0],
      [1.7, 4],
      [2.7, 1],
      [4.0, 1],
      [4.3, 7],
      [6.0, 7],
      [6.4, 10],
      [6.9, 9],
      [7.3, 3],
      [8.5, 5],
      [9.6, 2],
    ],
    4,
    0.6,
  );
  const open = sp(
    [
      [0, 0],
      [7.0, 0],
      [7.2, 1],
      [8.0, 0.8],
      [8.4, 0.3],
      [9.3, 0.25],
      [9.6, 0],
    ],
    5,
    0.7,
  );
  const bunX = spring(T, (t) => -roll(t - 0.02) * 1.1 - speed(roll, t) * 0.12, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(speed(pitch, t) * 2.2, -9, 9), 3, 0.3);
  const STEAM: [Letter, number, number][] = [
    ["ö", -1, 0],
    ["A", 1, 0.17],
    ["ع", -1, 0.35],
    ["é", 1, 0.52],
    ["ß", -1, 0.68],
    ["ñ", 1, 0.85],
  ];

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 1),
      br = Math.sin((t * TAU) / 2.75),
      laugh = span(t, 7.1, 8.1, 0.14),
      shake = laugh * Math.sin(t * TAU * 4.2) * 2.2,
      up = sip(t),
      ph = lean(t);
    const by = Y + br * 1.1 + shake * 0.8;
    const B = ([x, y]: Pt): Pt => [X + x * S0, by + y * S0];

    // the steam, curling out past her shoulders and turning into letters
    const warm = 1 - 0.75 * span(t, 2.3, 4.3, 0.3);
    STEAM.forEach(([ch, s, at], i) => {
      const u = mod(t / T - at, 1) * 2; // twice as long as the way up, so they are never crowded
      if (u >= 1) return;
      const k = clamp(u * 4) * clamp((1 - u) * 5) * warm,
        x = X + s * (158 + 84 * Math.sin(u * 2.1) + 13 * Math.sin(u * 9 + i)),
        y = 372 - u * 330;
      letter(
        S,
        ch,
        x,
        y,
        (1.35 + 0.75 * u) * k,
        14 * Math.sin(u * 7 + i * 2),
        5.4 * k,
        "sky",
        700 + i * 5,
      );
    });

    // and the steam itself, two curls on each side of her
    for (const q of [0, 1, 2, 3]) {
      const u = mod(t / 2.75 + q * 0.27, 1),
        s = q % 2 ? 1 : -1,
        far = q > 1 ? 44 : 0,
        w: Pt[] = [];
      for (let k = 0; k <= 22; k++) {
        const v = k / 22;
        w.push([
          X + s * (112 + far + 20 * v) + (8 + 7 * v) * Math.sin(v * 11 + q * 2 - (t * TAU * 3) / T),
          352 + far * 0.5 - (196 - far) * v,
        ]);
      }
      S.id = 520 + q;
      S.line(
        w,
        6 * Math.sin(u * Math.PI) * warm,
        0.9,
        "sky",
        clamp(u * 1.8 - 0.8),
        clamp(u * 1.8),
        0.3,
      );
    }

    bust(S, B);

    // where the mug is
    const W1 = 72,
      W2 = 60,
      H = 116,
      out = clamp(-up, 0, 1),
      size = 1 + 0.16 * out,
      cx = X + 26 * out + roll(t) * 0.5,
      cy = lerp(394, 306, Math.max(up, 0)) - 34 * out + br * 1.4 + shake,
      tilt = (roll(t) * 0.5 + 9 * out) * RAD;
    const M = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x * size, y * size, tilt);
      return [cx + u, cy + v];
    };
    const h = (H / 2) * Math.cos(ph),
      r1 = W1 * Math.sin(ph) * 0.9,
      r2 = W2 * Math.sin(ph) * 0.9;
    const arc = (w: number, y: number, ry: number) => {
      const o: Pt[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI;
        o.push([-w * Math.cos(a), y + ry * Math.sin(a)]);
      }
      return o;
    };

    const arms = [-1, 1].map((s) => {
      const z = 0.86 * size,
        edge = M([s * 67, 4]),
        turn = tilt + s * 0.07;
      const L = ([x, y]: Pt): Pt => {
        const [u, v] = rot(-s * x * z, y * z, turn);
        return [edge[0] + u, edge[1] + v];
      };
      const sh = B([s * 80, 62]),
        el: Pt = [X + s * (160 + 38 * Math.max(up, 0)), 500 - 6 * Math.max(up, 0) + br];
      return {
        s,
        L,
        a: sleeve(sh, el, L([-31, 66]), 32, 31, 22, [
          B([s * 34, 22]),
          B([s * 58, 31]),
          B([s * 80, 45]),
        ]),
      };
    });
    for (const { a } of arms) {
      S.mask(a.skin, 0.5);
      S.line(a.outer, 4.8, 0.5);
    }

    // her head
    const blink = Math.max(...[0.7, 1.62, 4.3, 6.42, 6.58, 9.6].map((a) => bump(t, a, 0.17))),
      glad = span(t, 7.12, 8.2, 0.12),
      wink = span(t, 8.6, 9.15, 0.1);
    head(S, {
      x: X + roll(t) * 0.5,
      y: Y + br * 0.8 + shake * 0.6 + pitch(t) * 4,
      s: S0,
      roll: roll(t),
      yaw: yaw(t),
      pitch: pitch(t),
      bun: [bunX(t) * 0.55, bunY(t), bunX(t) * 0.8],
      look: [0, lookY(t)],
      lid: [Math.max(blink, shut(t), wink < 0.5 ? wink * 1.6 : 0), Math.max(blink, shut(t))],
      joy: [Math.max(glad, wink), glad],
      brow: [brow(t), brow(t) - 5 * wink],
      wide: span(t, 6.2, 7.0, 0.15),
      fog: fog(t),
      blush: span(t, 3.4, 9.6, 0.6),
      mouth: {
        open: clamp(open(t) * (1 - 0.22 * laugh * (0.5 + 0.5 * Math.sin(t * TAU * 4.2)))),
        o: 0.55 * span(t, 6.2, 7.0, 0.1),
        w: lerp(1, 0.55, span(t, 4.4, 6.1, 0.2)) + 0.14 * glad,
        lift: lerp(1, 0.1, span(t, 4.4, 6.1, 0.2)),
        side: 0.7 * span(t, 8.4, 9.5, 0.2),
      },
    });

    // the mug
    S.id = 500;
    const top = arc(W1, -h, -Math.abs(r1)),
      low = arc(W2, h, Math.abs(r2)),
      body = [...top, ...low.slice().reverse()].map(M);
    S.mask(body, 0.7, "blue");
    if (ph > 0.02) {
      S.mask([...top, ...arc(W1, -h, r1).reverse()].map(M), 0.7);
      S.mask(
        [...arc(W1 * 0.9, -h + 3, -r1 * 0.72), ...arc(W1 * 0.9, -h + 3, r1 * 0.72).reverse()].map(
          M,
        ),
        0.7,
        "ink",
      );
      S.line(arc(W1, -h, r1).map(M), 4.4, 0.7);
      S.line(arc(W1 * 0.985, -h + 9, r1).map(M), 2.2, 0.8, "white");
    } else if (ph < -0.02) S.line(arc(W2, h, r2).map(M), 3.4, 0.7);
    S.line([...body, body[0], body[1]], 4.8, 0.7, "ink", 0, 1, 0.9);
    // Ü, which is also a smile
    const U = ([x, y]: Pt): Pt => M([x * 1.05, y * 1.05 * Math.cos(ph) - 4]);
    S.line(SMILE.map(U), 6.4, 0.85, "white");
    for (const x of [-8, 8]) S.add(poly(disc(x, -17, 4.2, 4.2, 0, 12).map(U)), "white");

    // both hands round it; the thumbs are on her side
    for (const { s, L, a } of arms) {
      const F = [
        [-7, 30, 29, 9.4, 9],
        [-3, 11, 39, 10.4, 1],
        [-3, -9, 43, 10.8, -6],
        [-7, -29, 38, 10.6, -15],
      ];
      const back: Pt[] = [
        [-47, 68],
        [-49, 48],
        [-46, 22],
        [-38, -6],
        [-26, -29],
        [-6, -41],
      ];
      const palm = through([[-4, 40], [-9, 52], [-13, 66], ...back], 6);
      S.id = 540 + s * 20;
      S.mask([...palm, [2, -30] as Pt, [2, 30] as Pt].map(L), 0.86);
      F.forEach(([x, y, l, r, g], i) => {
        const d = Math.max(
            bump(t, 0.35 + (3 - i) * 0.09 + (s > 0 ? 0.25 : 0), 0.24),
            bump(t, 5.0 + (3 - i) * 0.09 + (s > 0 ? 0.3 : 0), 0.24),
            bump(t, 5.5 + (3 - i) * 0.09 + (s > 0 ? 0.3 : 0), 0.24),
          ),
          f = finger(x, y, l * (1 - 0.1 * d), r, g - 13 * d, 3.5 + 7 * d),
          m = f.mid[5];
        S.mask(f.line.map(L), 0.86);
        S.line(f.line.slice(1, -1).map(L), 4.3, 0.84 + i * 0.02);
        if (i)
          S.line(
            (
              [
                [m[0] - 1, m[1] - r * 0.42],
                [m[0] + 1.4, m[1]],
                [m[0] - 1, m[1] + r * 0.3],
              ] as Pt[]
            ).map(L),
            1.9,
            0.95,
          );
      });
      S.mask([...palm, [-6, -20] as Pt, [-3, 10] as Pt].map(L), 0.86);
      S.line(
        through(
          [
            [-2, 40],
            [-9, 52],
            [-13, 68],
          ],
          6,
        ).map(L),
        4.4,
        0.86,
      );
      S.line(through(back, 7).map(L), 4.5, 0.84);
      const c = cuff(a, 23),
        c2 = cuff(a, 23.5, 14);
      S.mask([...a.outer.slice(-14), ...a.inner.slice(-8).reverse()], 0.7);
      S.line(a.outer.slice(-22), 4.8, 0.7);
      S.line(a.inFore, 4.6, 0.72);
      S.mask([...c, ...c2.slice().reverse()], 0.8);
      S.line(c, 4.4, 0.76);
      S.line(c2, 3, 0.78);
    }
    return S.layers;
  }
  return { T, still: 0.4, box: [13, 8, 594, 492], scene };
}
