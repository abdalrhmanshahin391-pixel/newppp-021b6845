// She waits for your answer; it is right, and she jumps.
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
  hash,
  mod,
  trace,
  through,
  soft,
  disc,
  ink,
  sheet,
  star,
  letter,
  type Film,
  type Letter,
  type Pt,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

/* ---------- 3. she waits for your answer; it is right; she jumps ---------- */
export function jumpFilm(): Film {
  const T = 8.4,
    S0 = 0.57,
    X = 218,
    GY = 452;
  const sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  const UP: [number, number, number][] = [
    [2.92, 3.68, 64],
    [4.0, 4.44, 26],
  ]; // leaves the ground, lands, how high
  const air = (t: number) => {
    for (const [a, b, h] of UP) {
      const u = (t - a) / (b - a);
      if (u > 0 && u < 1) return 4 * h * u * (1 - u);
    }
    return 0;
  };
  const flying = (t: number) =>
    Math.max(...UP.map(([a, b]) => smooth((t - a) / 0.07) * (1 - smooth((t - b + 0.07) / 0.07))));
  /* how deep the knees bend: 0 stands, 1 deep */
  const crouch = sp(
    [
      [0, 0],
      [2.36, 0],
      [2.5, -0.08],
      [2.82, 1.02],
      [2.9, 0.5],
      [2.95, -0.12],
      [3.6, -0.05],
      [3.69, 0.1],
      [3.8, 0.85],
      [3.96, 0.3],
      [4.02, -0.08],
      [4.42, 0],
      [4.55, 0.5],
      [4.8, 0],
      [5.3, 0],
      [5.45, 0.28],
      [5.75, 0],
      [7.4, 0],
    ],
    4.4,
    0.62,
  );
  const toes = (t: number) =>
    t < 2.2 || t > 7.5
      ? Math.max(0, Math.sin(((t - 0.15) * TAU) / 0.6)) *
        5 *
        smooth((mod(t + 1, T) - 0.3) / 0.5) *
        (1 - smooth((t - 1.75) / 0.2) * (t < 4 ? 1 : 0))
      : 0;
  /* the hands, from the middle of the shoulders: x outward, y down (viewer's left, then right) */
  const HK: [number, Pt, Pt][] = [
    [0, [6, 33], [6, 33]],
    [2.36, [6, 33], [6, 33]],
    [2.5, [12, 22], [12, 22]],
    [2.84, [60, 76], [60, 76]],
    [2.92, [80, 44], [80, 44]],
    [3.02, [84, -20], [84, -20]],
    [3.12, [70, -62], [72, -60]],
    [3.35, [74, -66], [80, -58]],
    [3.62, [72, -52], [82, -40]],
    [3.84, [84, -6], [86, 2]],
    [4.04, [76, -52], [68, -62]],
    [4.28, [82, -54], [70, -66]],
    [4.6, [78, -38], [76, -42]],
    [5.12, [68, -62], [70, -60]],
    [5.36, [47, 0], [47, 0]],
    [5.5, [45, 4], [45, 4]],
    [5.72, [46, -6], [46, -6]],
    [5.95, [44, 2], [44, 2]],
    [6.22, [30, 24], [30, 24]],
    [6.6, [7, 30], [7, 30]],
    [7.4, [6, 33], [6, 33]],
  ];
  const hand = [1, 2].map((k) =>
    [0, 1].map((j) =>
      spring(
        T,
        track(
          T,
          HK.map((r): Key => [r[0], (k === 1 ? r[1] : r[2])[j]]),
        ),
        4.8,
        0.58,
      ),
    ),
  );
  const sway = sp(
    [
      [0, -2],
      [0.62, 2],
      [1.24, -2],
      [1.86, 1],
      [2.3, 0],
      [3.0, 0],
      [3.3, 6],
      [3.8, -2],
      [4.2, -7],
      [4.6, 3],
      [5.0, -4],
      [5.4, 0],
      [6.4, 5],
      [7.0, -5],
      [7.6, 3],
      [8, 0],
    ],
    1.7,
    0.5,
  );
  const roll = spring(T, (t) => sway(t - 0.06) * 1.5 + (t > 1.95 && t < 2.3 ? 4 : 0), 2.3, 0.45);
  const pitch = sp(
    [
      [0, 0],
      [1.9, 0],
      [2.4, -0.1],
      [2.82, 0.7],
      [3.0, -0.75],
      [3.4, -0.3],
      [3.78, 0.55],
      [4.0, 0],
      [4.25, -0.5],
      [4.6, 0.1],
      [5.4, 0.35],
      [5.7, 0],
      [7, 0],
    ],
    3.4,
    0.5,
  );
  const yaw = sp(
    [
      [0, 0],
      [1.93, 0],
      [2.03, 0.75],
      [2.25, 0.75],
      [2.36, 0],
      [3.3, 0.1],
      [4.2, -0.15],
      [5.2, 0],
      [6.4, 0.25],
      [7.0, -0.2],
      [7.5, 0],
    ],
    3.4,
    0.6,
  );
  const lookX = track(T, [
      [0, 0],
      [1.9, 0],
      [1.96, 0.8],
      [2.26, 0.8],
      [2.33, 0],
      [7.35, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [1.9, 0],
      [1.96, -0.55],
      [2.26, -0.55],
      [2.33, 0],
      [7.35, 0],
    ]);
  const brow = sp(
      [
        [0, 2],
        [1.9, 2],
        [2.0, 8],
        [2.7, 9],
        [3.0, 7],
        [4.6, 4],
        [5.4, 6],
        [6.2, 4],
        [7.4, 2],
      ],
      5,
      0.6,
    ),
    hope = sp(
      [
        [0, 1],
        [1.9, 1],
        [2.05, 0.1],
        [6, 0.1],
        [7.2, 0.3],
        [7.8, 1],
      ],
      3,
      0.8,
    );
  const open = sp(
    [
      [0, 0],
      [2.33, 0],
      [2.42, 0.5],
      [2.8, 0.3],
      [2.95, 1.1],
      [4.7, 1],
      [5.2, 0.7],
      [5.42, 1],
      [6.1, 0.75],
      [6.6, 0.1],
      [6.9, 0],
    ],
    5,
    0.7,
  );
  const rise = (t: number) => air(t) - crouch(t) * 26;
  const bunX = spring(T, (t) => -roll(t - 0.02) * 0.8, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(speed(rise, t, 0.03) * 0.085, -26, 26), 3.1, 0.26);
  const hem = spring(T, (t) => clamp(-speed(rise, t, 0.03) * 0.02, -4, 9), 3, 0.35);
  const twirl = spring(
    T,
    track(T, [
      [0, 0],
      [1.72, 0],
      [1.9, 1],
      [7.05, 1],
      [7.3, 0],
    ]),
    3,
    0.5,
  );
  const PIECES: {
    vx: number;
    vy: number;
    w: number;
    r: number;
    k: number;
    wait: number;
    life: number;
  }[] = [];
  for (let i = 0; i < 34; i++) {
    const a = i < 6 ? (-168 + i * 31) * RAD : (-90 + hash(i + 3) * 92) * RAD,
      v = i < 6 ? [330, 400, 400, 420, 400, 350][i] : 250 + 230 * Math.abs(hash(i * 5 + 2));
    PIECES.push({
      vx: Math.cos(a) * v * 0.92,
      vy: Math.sin(a) * v,
      w: hash(i * 7) * 9,
      r: hash(i * 11) * 3,
      k: i % 5,
      wait: Math.abs(hash(i * 13)) * 0.09,
      life: 1.75 + 0.6 * Math.abs(hash(i * 17)),
    });
  }
  const CH: Letter[] = ["A", "ع", "ß", "ñ", "é", "ö"];

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 0.55),
      cr = crouch(t),
      fly = flying(t),
      idle = Math.sin((t * TAU) / 2.8),
      a0 = air(t),
      tp = toes(t),
      sw = sway(t) * RAD;
    const st =
      1 +
      clamp(speed(rise, t, 0.02) * 0.00022, -0.06, 0.1) * (fly > 0.1 ? 1 : 0.6) -
      0.05 * clamp(cr); // stretch on the way up, squash on landing
    const hip = [X + sway(t) * 0.7, GY - 128 + cr * 27 - a0 - tp + idle * 0.5];
    const up = (x: number, y: number, k = 1): Pt => {
      const [u, v] = rot(x, y * st, sw * k);
      return [hip[0] + u, hip[1] + v];
    }; // from the hip, along the spine
    const SH = -91,
      C = up(0, SH),
      sy = idle * -0.8;
    const Q = (x: number, y: number): Pt => {
      const p = up(x, SH + y, 1);
      return [p[0], p[1] + sy];
    };

    // ground, and the puffs when she lands
    const g = 1 - clamp(a0 / 95);
    S.line(
      through(
        [
          [X - 74 * g, GY + 17],
          [X - 20, GY + 19],
          [X + 30, GY + 18],
          [X + 78 * g, GY + 16.5],
        ],
        8,
      ),
      3.2 * (0.4 + 0.6 * g),
      0.95,
    );
    for (const [q, z] of [
      [3.68, 1],
      [4.44, 0.6],
    ]) {
      const u = (t - q) / 0.5;
      if (u > 0 && u < 1)
        for (const s of [-1, 1])
          for (const k of [0, 1]) {
            const r = (5 + 7 * u) * z,
              x = X + s * (58 + k * 15 + 44 * u * z),
              y = GY + 11 - k * 8 - 9 * u;
            const o: Pt[] = [];
            for (let i = 0; i <= 9; i++) {
              const b = (s > 0 ? -170 : -10) * RAD + ((s * i) / 9) * 4.1;
              o.push([x + Math.cos(b) * r, y + Math.sin(b) * r]);
            }
            S.add(ink(o, 3 * (1 - u), 800 + k + s * 3 + 5, seed, 0, 1, 0.4), "ink");
          }
    }

    // confetti, behind her
    PIECES.forEach((p, i) => {
      const w = t - 3.02 - p.wait;
      if (w <= 0 || w > p.life) return;
      const d = (1 - Math.exp(-2.1 * w)) / 2.1,
        x = X + p.vx * (d + 0.17) + 7 * Math.sin(w * 4 + i),
        y = 208 + p.vy * (d * 0.8 + 0.15) + 70 * w * w,
        o = clamp((p.life - w) / 0.45) * clamp(w * 12);
      if (i < 6)
        letter(
          S,
          CH[i],
          x,
          y,
          1.45 * o,
          22 * Math.sin(w * 3.4 + i * 2),
          4.2 * o,
          "blue",
          720 + i * 4,
        );
      else if (p.k === 1) star(S, x, y, 7 * o, p.w * w * 40);
      else {
        const an = p.r + p.w * w,
          f = Math.abs(Math.cos(w * 7 + i)) * 0.75 + 0.25,
          [u, v] = rot(6.5 * f * o, 0, an);
        S.add(
          ink(
            [
              [x - u, y - v],
              [x + v * 0.2, y - u * 0.2],
              [x + u, y + v],
            ],
            4.4 * o,
            760 + i,
            seed,
            0,
            1,
            0.3,
            0.8,
          ),
          i % 2 ? "blue" : "ink",
        );
      }
    });

    // your answer, in a bubble: a question mark that turns into a tick
    {
      const tw = twirl(t),
        bob = 3 * Math.sin((t * TAU * 3) / T),
        pop = 1 + 0.16 * bump(t, 1.78, 0.4) + 0.05 * bump(t, 2.94, 0.4),
        cx = 385,
        cy = 158 + bob,
        P = ([x, y]: Pt): Pt => [cx + (x - 345) * 0.92 * pop, cy + (y - 101) * 0.92 * pop];
      S.mask(
        trace(
          "M394 74 C390 56 310 54 296 72 C286 90 288 124 300 136 C316 146 352 146 370 140 L392 162 L384 136 C398 126 400 92 394 74",
        ).map(P),
        0.84,
      );
      S.line(
        trace(
          "M394 74 C390 56 310 54 296 72 C286 90 288 124 300 136 C316 146 352 146 370 140 L392 162 L384 136 C398 126 400 92 394 74",
        ).map(P),
        4,
        0.84,
      );
      const turnTo = (l: Pt[], k: number, w: number, a: number, b: number, id: number) => {
        const q = Math.abs(k);
        if (q > 0.06)
          S.add(
            ink(
              l.map(([x, y]) => P([345 + (x - 345) * q, y])),
              w,
              id,
              seed,
              a,
              b,
              0.5,
              0.7,
            ),
            "blue",
          );
      };
      if (S.on(0.9) > 0.5) {
        if (tw < 0.5) {
          turnTo(
            trace("M329 91 C330 74 362 74 361 92 C360 104 345 102 345 116"),
            1 - tw * 2,
            7.4,
            0,
            1,
            690,
          );
          S.add(soft(disc(...P([345, 127]), 4.2, 4.2, 0, 12)), "blue");
        } else
          turnTo(
            trace("M325 102 C331 108 336 114 340 121 C347 106 356 93 368 82"),
            tw * 2 - 1,
            9,
            0,
            t < 4 ? smooth((t - 1.8) / 0.26) : 1,
            692,
          );
      }
      for (let k = 0; k < 7; k++) {
        const u = clamp((t - 1.9) / 0.45);
        if (u > 0 && u < 1) {
          const b = ((k / 7) * 360 - 90) * RAD,
            r0 = 56 + 16 * u,
            r1 = r0 + 13 * (1 - u) + 2;
          S.add(
            ink(
              [
                [cx + Math.cos(b) * r0, cy + Math.sin(b) * r0 * 0.8],
                [cx + (Math.cos(b) * (r0 + r1)) / 2, cy + ((Math.sin(b) * (r0 + r1)) / 2) * 0.8],
                [cx + Math.cos(b) * r1, cy + Math.sin(b) * r1 * 0.8],
              ],
              4 * (1 - u * 0.7),
              680 + k,
              seed,
              0,
              1,
              0.3,
            ),
            "blue",
          );
        }
      }
    }

    // legs and shoes
    const second = t > 3.85 && t < 4.6;
    const legs = [-1, 1].map((s) => {
      const H = up(s * 13, 2, 0.4),
        kick = second ? -s : s; // in the air one leg stretches, the other kicks up
      const gnd = [X + s * 21, GY],
        free =
          kick < 0
            ? [hip[0] - 13 * (second ? -1 : 1), hip[1] + 116]
            : [hip[0] + s * 50, hip[1] + 70];
      const k = Math.min(fly, smooth(a0 / 22)),
        A: Pt = [lerp(gnd[0], free[0], k), Math.min(lerp(gnd[1] - a0, free[1], k), GY)],
        l = 64.5,
        d = Math.min(dist(H, A), l * 2 - 0.5),
        hgt = Math.sqrt(l * l - (d * d) / 4),
        dir: Pt = [(A[0] - H[0]) / (dist(H, A) || 1), (A[1] - H[1]) / (dist(H, A) || 1)];
      const n = s > 0 ? [dir[1], -dir[0]] : [-dir[1], dir[0]],
        kb = lerp(lerp(0.3, 0.66, clamp(cr)), 0.85, k),
        K: Pt = [(H[0] + A[0]) / 2 + n[0] * hgt * kb, (H[1] + A[1]) / 2 + n[1] * hgt * kb];
      return {
        s,
        H,
        K,
        A,
        dir: [(A[0] - K[0]) / dist(K, A), (A[1] - K[1]) / dist(K, A)],
        k: k * (kick > 0 ? 1 : 0.55),
        a: sleeve(H, K, A, 17.5, 15, 12, [up(s * 27, -14, 0.5), up(s * 29, 0, 0.45)], s),
      };
    });
    for (const { s, A, dir, a, k } of legs) {
      // the shoe turns with the shin when she is off the ground; heels lift when she is on her toes
      const an = Math.atan2(dir[1], dir[0]) - Math.PI / 2,
        tilt = an * k * 1 + s * k * 0.55 + s * tp * 0.035,
        F = ([x, y]: Pt): Pt => {
          const [u, v] = rot(s * x, y, tilt);
          return [A[0] + u, A[1] + v + (k < 0.1 ? tp * 0.9 * clamp(x / 20) : 0)];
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
      S.mask(shoe.concat([[0, -8]]).map(F), 0.8, "blue");
      S.line(shoe.map(F), 3.4, 0.8);
      S.line(
        through(
          [
            [-10.5, 10.5],
            [4, 11.5],
            [25, 10],
          ],
          5,
        ).map(F),
        2,
        0.82,
      );
      S.mask([...a.outer, ...a.inner.slice().reverse()], 0.74);
      S.line(a.outer, 3.9, 0.7);
      S.line(a.inner, 3.9, 0.72);
      const w = cuff({ ...a, W: A }, 12.5, 0);
      S.line(w, 3.5, 0.78);
    }

    // jacket: waist, hem that swings, lapels
    const hm = hem(t),
      he = (x: number, y: number): Pt => {
        const p = up(x, y, 0.55);
        return [p[0], p[1]];
      };
    const sideL = [Q(-31, 24), up(-26, -52), he(-27, -22), he(-33 - hm, 13 - hm * 0.7)],
      sideR = [he(33 + hm, 13 - hm * 0.7), he(27, -22), up(26, -52), Q(31, 24)];
    const hemL = [he(-33 - hm, 13 - hm * 0.7), he(-18, 17), he(-4, 15)],
      hemR = [he(4, 15), he(18, 17), he(33 + hm, 13 - hm * 0.7)];
    S.mask(
      [
        Q(-18, 0),
        Q(-34, 8),
        ...through(sideL, 5),
        ...through(hemL, 4),
        he(0, 6),
        ...through(hemR, 4),
        ...through(sideR, 5),
        Q(34, 8),
        Q(18, 0),
      ],
      0.62,
    );
    const nk = up(0, SH - 14, 1),
      hd = [lerp(Q(0, 0)[0], nk[0], 0.8), Q(0, -12)[1] - 1];
    S.mask([Q(-8.5, -20), Q(-9, -3), Q(-17, 1), Q(17, 1), Q(9, -3), Q(8.5, -20)], 0.5);
    S.line([Q(-8.5, -17), Q(-8.5, -9), Q(-9, -3)], 3.8, 0.5);
    S.line([Q(8.5, -17), Q(8.5, -9), Q(9, -3)], 3.8, 0.5);
    S.line([Q(-9, -3), Q(0, 9), Q(9, -3)], 2.8, 0.52);
    S.line(through(sideL, 7), 3.9, 0.62);
    S.line(through(sideR, 7), 3.9, 0.62);
    S.line(through(hemL, 6), 3.7, 0.66);
    S.line(through(hemR, 6), 3.7, 0.66);
    S.line(through([Q(-17, 1), Q(-10, 24), Q(-2.5, 47), he(-3, -20), he(-4, 15)], 7), 3.8, 0.56);
    S.line(through([Q(17, 1), Q(10, 24), Q(2.5, 47), he(3, -20), he(4, 15)], 7), 3.8, 0.56);
    S.line([Q(-17, 1), Q(-21, 11), Q(-13, 15)], 2.8, 0.58);
    S.line([Q(17, 1), Q(21, 11), Q(13, 15)], 2.8, 0.58);
    {
      const p = Q(24, 27);
      S.fill(disc(p[0], p[1], 3.6), "blue", 0.7);
    }

    // arms: over the jacket; the hands come over the head's edge when they are clasped
    const arms = [-1, 1].map((s, i) => {
      const [hx, hy] = hand[i].map((f) => f(t)),
        cl = clamp(1 - (hx - 7) / 14) * smooth((hy - 8) / 14),
        P = Q(s * 31, 10),
        W0 = Q(s * hx, hy + 8);
      const l = 47,
        dd = dist(P, W0),
        d = clamp(dd, 8, l * 2 - 0.5),
        W = dd > d ? mix(P, W0, d / dd) : W0,
        dir: Pt = [(W[0] - P[0]) / dd, (W[1] - P[1]) / dd],
        n = [dir[1], -dir[0]];
      const pole = n[0] * s * 0.62 + n[1] * 0.78,
        h =
          Math.min(Math.sqrt(l * l - (d * d) / 4), 22 + d * 0.42) *
          Math.sign(pole) *
          smooth(Math.abs(pole) * 3.2); // elbows hang down and out
      const E: Pt = [(P[0] + W[0]) / 2 + n[0] * h, (P[1] + W[1]) / 2 + n[1] * h];
      return {
        s,
        up: hy < 6 && hx > 38,
        W,
        E,
        cl,
        a: sleeve(P, E, W, 13.5, 12.5, 10, [Q(s * 17, 1), Q(s * 27, 4.5)], s),
      };
    });
    type Arm = (typeof arms)[number];
    const drawArm = ({ a, cl, s }: Arm) => {
      S.id = 300 + s * 20;
      if (cl > 0.2) S.mask([a.inner[0], ...a.inner, a.inner[0]], 0.58);
      S.mask([...a.outer.slice(4), ...a.inner.slice(4).reverse()], 0.58);
      S.line(a.outer, 3.9, 0.54);
      S.line(a.inner, 3.8, 0.56);
    };
    const fist = ({ s, W, E, cl }: Arm) => {
      S.id = 305 + s * 20;
      const an = Math.atan2(W[1] - E[1], W[0] - E[0]) + Math.PI / 2,
        tw = lerp(an, s * -0.5, cl),
        z = 0.92,
        M = ([x, y]: Pt): Pt => {
          const [u, v] = rot(s * x * z, y * z, tw);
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
      S.mask(body.map(M), 0.82);
      S.line(body.map(M), 3.6, 0.82);
      for (const [x, y0, y1] of [
        [-4.6, -23, -13.5],
        [1.4, -23.5, -13],
        [7, -22, -13.5],
      ])
        S.line(
          (
            [
              [x, y0],
              [x + 0.5, (y0 + y1) / 2],
              [x, y1],
            ] as Pt[]
          ).map(M),
          2.5,
          0.85,
        );
      S.line(
        through(
          [
            [-11.5, -9],
            [-4, -12],
            [3.5, -11],
            [4.5, -6.5],
            [-2, -4.8],
          ],
          5,
        ).map(M),
        2.9,
        0.86,
      ); // the thumb across the fingers
      return M;
    };
    const cuffs = ({ a, s }: Arm) => {
      S.id = 314 + s * 20;
      const c = cuff(a, 10.6, 0),
        c2 = cuff(a, 10.8, 6.5);
      S.mask([...c, ...c2.slice().reverse()], 0.6);
      S.line(c, 3.4, 0.66);
      S.line(c2, 2.3, 0.68);
    };
    const raised = arms.map((m) => m.up);
    arms.forEach((m, i) => {
      if (raised[i]) {
        drawArm(m);
        fist(m);
        cuffs(m);
      }
    });

    // head
    const laugh = span(t, 3.0, 4.9, 0.1) + span(t, 5.35, 6.1, 0.1),
      sh = laugh * Math.sin(t * TAU * 4.4),
      glad = span(t, 3.02, 3.62, 0.06) + span(t, 4.0, 5.1, 0.1) + span(t, 5.38, 6.35, 0.1);
    const blink = Math.max(
      ...[0.8, 1.62, 2.31, 3.0, 3.66, 3.98, 5.14, 6.42, 7.4].map((a) => bump(t, a, 0.16)),
    );
    S.id = 400;
    head(
      S,
      {
        x: hd[0],
        y: hd[1] + pitch(t) * 2.5 + sh * 0.7,
        s: S0,
        roll: roll(t) + sway(t) * 0.4,
        yaw: yaw(t),
        pitch: pitch(t),
        thick: 0.84,
        band: 1.05,
        pupil: 7.4,
        bun: [bunX(t) * 0.7, bunY(t), bunX(t)],
        stretch: 1 + (st - 1) * 0.8,
        look: [lookX(t), lookY(t)],
        lid: [blink, blink],
        joy: [glad, glad],
        brow: [brow(t) + 1, brow(t) + 1],
        frown: -hope(t) * 0.75,
        wide: span(t, 1.95, 2.95, 0.1),
        blush: span(t, 2.95, 6.9, 0.2),
        mouth: {
          o: span(t, 2.36, 2.88, 0.06) * 0.9,
          open: clamp(
            open(t) * (1 - 0.15 * (laugh > 0.5 ? 0.5 + 0.5 * Math.sin(t * TAU * 4.4) : 0)),
            0,
            1.15,
          ),
          w: 1.05 + 0.22 * clamp(open(t)),
          lift: lerp(1.05, 0.75, hope(t)),
        },
      },
      0,
    );

    arms.forEach((m, i) => {
      if (!raised[i]) drawArm(m);
    });
    arms.forEach((m, i) => {
      if (!raised[i]) {
        fist(m);
        cuffs(m);
      }
    });
    // speed lines under her on the way up
    for (const x of [-46, 0, 44]) {
      const u = (t - 2.95) / 0.36;
      if (u > 0 && u < 1)
        S.add(
          ink(
            through(
              [
                [X + x, GY + 2 - u * 26],
                [X + x * 0.97, GY - 20 - u * 34],
                [X + x * 0.94, GY - 44 - u * 44],
              ],
              5,
            ),
            3.4 * Math.sin(u * Math.PI),
            660 + x,
            seed,
            0,
            1,
            0.4,
          ),
          "ink",
        );
    }
    return S.layers;
  }
  return { T, still: 3.3, box: [-2, 1, 476, 476], cut: false, scene };
}
