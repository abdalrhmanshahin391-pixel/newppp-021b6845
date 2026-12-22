// She writes hello in the air between you, in the language being learned, and blows it your way.
import { head } from "./head.ts";
import { sleeve, cuff, finger } from "./limbs.ts";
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
  mod,
  trace,
  through,
  desk,
  disc,
  ink,
  sheet,
  star,
  letter,
  type Fill,
  type Film,
  type Pt,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

/* ---------- 2. she writes a word in the air between you, then blows it your way ---------- */
export function glassFilm(hello: "Hallo" | "Hello"): Film {
  const T = 11,
    S0 = 0.84,
    X = 160,
    Y = 236;
  const sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  // path, from, to: when the pen is down
  const WORD = (
    [
      ["M283 106 C281 132 280 160 279 188", 0.62, 0.92],
      ["M319 103 C317 132 317 162 318 187", 1.12, 1.4],
      ["M280 149 C293 144 306 143 318 145", 1.58, 1.78],
      [
        (hello === "Hello"
          ? "M334 171 C345 172 359 168 358 159 C356 147 334 149 333 170 C333 190 356 192 367 186"
          : "M357 151 C349 141 333 146 332 166 C331 186 347 191 355 173 C357 166 358 158 358 151 C357 166 357 185 366 187") +
          " C376 187 384 150 385 124 C386 101 375 102 375 124 C375 148 376 185 386 187 C396 188 404 150 405 124 C406 101 395 102 395 124 C395 148 397 185 407 187 C413 187 416 180 418 170 C422 151 443 150 443 168 C443 190 418 193 417 172 C417 162 424 156 434 158",
        1.98,
        4.1,
      ],
      ["M286 215 C330 205 392 203 446 210", 4.5, 4.8],
    ] as [string, number, number][]
  ).map(([d, a, b]) => {
    const p = trace(d, 3),
      at = [0];
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + dist(p[i], p[i - 1]));
    return { p, a, b, at, L: at[at.length - 1] };
  });
  type Stroke = (typeof WORD)[number];
  const along = (l: Stroke, k: number) => {
    const s = clamp(k) * l.L;
    let i = 1;
    while (i < l.p.length - 1 && l.at[i] < s) i++;
    return mix(l.p[i - 1], l.p[i], (s - l.at[i - 1]) / (l.at[i] - l.at[i - 1] || 1));
  };
  const pace = (u: number) => {
    u = clamp(u);
    return lerp(u, smooth(u), 0.6);
  };
  /* where the pen's point is: on a stroke, travelling between two, or acting */
  const ACT: [number, Pt][] = [
    [5.25, [420, 252]],
    [5.68, [428, 236]],
    [5.78, [420, 220]],
    [5.9, [428, 238]],
    [6.08, [420, 220]],
    [6.2, [430, 240]],
    [6.7, [400, 268]],
    [7.3, [356, 300]],
    [8.3, [372, 306]],
    [9.2, [366, 298]],
    [10.2, [318, 170]],
    [T, [300, 132]],
    [T + 0.62, WORD[0].p[0]],
  ];
  const actX = track(
    T,
    ACT.slice(0, -1)
      .map(([t, p]): Key => [mod(t, T), p[0]])
      .concat([
        [4.8, 446],
        [0.62, 283],
      ])
      .sort((a, b) => a[0] - b[0]),
  );
  const actY = track(
    T,
    ACT.slice(0, -1)
      .map(([t, p]): Key => [mod(t, T), p[1]])
      .concat([
        [4.8, 210],
        [0.62, 106],
      ])
      .sort((a, b) => a[0] - b[0]),
  );
  const point = (t: number): Pt => {
    t = mod(t, T);
    for (let i = 0; i < WORD.length; i++) {
      const l = WORD[i];
      if (t >= l.a && t <= l.b) return along(l, pace((t - l.a) / (l.b - l.a)));
      const n = WORD[i + 1];
      if (n && t > l.b && t < n.a) {
        const u = smooth((t - l.b) / (n.a - l.b)),
          p = mix(l.p[l.p.length - 1], n.p[0], u),
          h = Math.sin(u * Math.PI);
        return [p[0] + 5 * h, p[1] + 5 * h];
      }
    }
    return [actX(t), actY(t)];
  };
  const turn = spring(
    T,
    (t) => {
      const p = point(t);
      return lerp(0, 33, clamp((p[0] - 280) / 160)) + (t > 6.4 && t < 9.7 ? 16 : 0);
    },
    2.2,
    0.75,
  );
  const lean = spring(
    T,
    (t) =>
      (point(t)[0] - 300) * (t > 6.4 && t < 10 ? 0.02 : 0.11) +
      (t > 6.5 && t < 7.25 ? -9 : t >= 7.25 && t < 8.4 ? 13 : 0),
    1.8,
    0.55,
  );
  const breath = sp(
    [
      [0, 0],
      [6.35, 0],
      [7.15, 1],
      [7.35, 0.9],
      [8.2, -0.35],
      [9, 0],
    ],
    2.4,
    0.6,
  );
  const you = track(T, [
    [0, 1],
    [0.35, 1],
    [0.5, 0],
    [2.42, 0],
    [2.52, 1],
    [3.05, 1],
    [3.15, 0],
    [4.86, 0],
    [4.96, 1],
    [T - 0.01, 1],
  ]); // 1 = her eyes are on you
  const yawT = (t: number) => {
    const w = 1 - you(t);
    return clamp((point(t)[0] - 235) / 330) * lerp(0.18, 0.85, w) + (t > 7.2 && t < 8.3 ? 0.22 : 0);
  };
  const yaw = spring(T, yawT, 2.4, 0.6),
    pitch = sp(
      [
        [0, 0],
        [0.6, -0.1],
        [4.2, 0.1],
        [5.0, 0],
        [6.4, 0],
        [7.1, -0.6],
        [7.4, 0.34],
        [8.1, 0.3],
        [8.6, -0.12],
        [9.6, -0.05],
      ],
      2.6,
      0.55,
    );
  const roll = sp(
    [
      [0, -3],
      [0.7, 3],
      [2.4, 4],
      [2.6, -2],
      [3.1, -1],
      [3.3, 4.5],
      [4.8, 5],
      [5.1, -6],
      [6.3, -5],
      [6.9, -2],
      [7.4, 4],
      [8.3, 3],
      [8.8, -5],
      [10.2, -4],
    ],
    1.8,
    0.5,
  );
  const browL = sp(
    [
      [0, 2],
      [0.6, -1],
      [2.4, -1],
      [2.55, 6],
      [3.1, 4],
      [3.3, -1],
      [4.8, 0],
      [5.05, 8],
      [6.2, 5],
      [6.8, 7],
      [7.3, -2],
      [8.2, 0],
      [8.7, 7],
      [9.0, 2],
      [9.3, 7],
      [9.8, 3],
    ],
    4,
    0.6,
  );
  const browR = sp(
    [
      [0, 2],
      [0.6, -1],
      [2.4, -1],
      [2.55, 2],
      [3.1, 2],
      [3.3, -1],
      [4.8, 0],
      [5.05, 8],
      [6.2, 5],
      [6.8, 7],
      [7.3, -2],
      [8.2, 0],
      [8.7, 2],
      [9.0, 7],
      [9.3, 2],
      [9.8, 3],
    ],
    4,
    0.6,
  );
  const open = sp(
    [
      [0, 0],
      [4.85, 0],
      [5.05, 0.75],
      [6.0, 0.6],
      [6.35, 0],
      [8.35, 0],
      [8.6, 0.8],
      [9.3, 0.6],
      [9.8, 0.05],
    ],
    4,
    0.7,
  );
  const bunX = spring(T, (t) => -roll(t - 0.02) * 1.0 - speed(lean, t) * 0.16, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(-speed(pitch, t) * 2.4, -8, 8), 3, 0.3);

  /* the word letter by letter, for the moment she blows: each has its strokes, its middle and its own way of flying */
  const cur = WORD[3],
    cutAt = (x: number) => {
      let b = 0,
        bd = 1e9;
      cur.p.forEach((p, i) => {
        const d = Math.hypot(p[0] - x, (p[1] - 187.5) * 2);
        if (d < bd) {
          bd = d;
          b = i;
        }
      });
      return b;
    };
  const c1 = cutAt(367),
    c2 = cutAt(387),
    c3 = cutAt(407);
  const FLY = [
    [WORD[0].p, WORD[1].p, WORD[2].p],
    [cur.p.slice(0, c1 + 1)],
    [cur.p.slice(c1, c2 + 1)],
    [cur.p.slice(c2, c3 + 1)],
    [cur.p.slice(c3)],
  ].map((l, i) => {
    const all = l.flat(),
      xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1]);
    return {
      l,
      c: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2],
      to: [
        [-20, -92, -30],
        [6, 92, 24],
        [30, -122, 24],
        [80, -56, -34],
        [50, 66, 36],
      ][i],
      wait: [0, 0.09, 0.16, 0.24, 0.33][i],
    };
  });
  const BLOW = 7.38;

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 0.85),
      ln = lean(t),
      br = breath(t),
      idle = Math.sin((t * TAU) / 2.75);
    const up = br * -7 - idle * 0.9;
    const Bx = (y: number) => ln * clamp((480 - y) / 200, 0, 1.15);
    const B = ([x, y]: Pt): Pt => {
      const X1 = X + (x - 192) * S0,
        Y1 = Y + (y - 300) * S0;
      return [X1 + Bx(Y1), Y1 + up * clamp((400 - Y1) / 120)];
    };
    const J = ([x, y]: Pt): Pt => [x + Bx(y), y + up * clamp((400 - y) / 120)]; // jacket points, drawn at full size

    // the paper does not show through her
    S.mask(
      [
        B([174, 284]),
        B([208, 284]),
        J([189, 255]),
        ...(
          [
            [226, 280],
            [226, 322],
            [219, 352],
            [214, 386],
            [217, 424],
            [228, 470],
            [234, 514],
            [86, 514],
            [92, 470],
            [103, 424],
            [106, 386],
            [101, 352],
            [94, 322],
            [94, 280],
            [131, 255],
          ] as Pt[]
        ).map(J),
      ],
      0.5,
    );
    // jacket
    S.line(trace("M174 284 C174 296 173 302 172 312").map(B), 4.6, 0.5);
    S.line(trace("M208 284 C208 294 209 302 210 312").map(B), 4.6, 0.5);
    S.line(trace("M172 312 L191 336 L210 312").map(B), 3.5, 0.52);
    S.line(
      through(
        [
          [94, 322],
          [101, 352],
          [106, 386],
          [103, 424],
          [92, 470],
          [86, 514],
        ],
        7,
      ).map(J),
      4.4,
      0.66,
    );
    S.line(
      through(
        [
          [226, 322],
          [219, 352],
          [214, 386],
          [217, 424],
          [228, 470],
          [234, 514],
        ],
        7,
      ).map(J),
      4.4,
      0.66,
    );
    S.line(trace("M131 255 C138 285 147 318 154.5 348 C156 396 155 450 154 514").map(J), 4.1, 0.58);
    S.line(trace("M189 255 C182 285 173 318 165.5 348 C164 396 165 450 166 514").map(J), 4.1, 0.58);
    S.line(trace("M131 255 C126 262 123 269 122 275 L137 281").map(J), 3.5, 0.56);
    S.line(trace("M189 255 C194 262 197 269 198 275 L183 281").map(J), 3.5, 0.56);
    S.line(
      through(
        [
          [190, 420],
          [201, 417],
          [212, 418],
        ],
        5,
      ).map(J),
      3,
      0.7,
    );
    {
      const p = J([201, 291]);
      S.fill(disc(p[0], p[1], 5.6 * S.on(0.7)), "blue", 0.7);
      for (const y of [368, 400]) {
        const b = J([174, y]);
        S.fill(disc(b[0], b[1], 2.6, 2.6, 0, 10), "ink", 0.72);
      }
    }

    // the other hand rests on her hip
    {
      const P = J([94, 292]),
        E: Pt = [31 + ln * 0.5, 372 + up * 0.3],
        W: Pt = [80 + ln * 0.1, 413];
      const a = sleeve(P, E, W, 24, 22, 17, [J([131, 255]), J([113, 263]), J([92, 273])]);
      S.mask([...a.outer.slice(6), ...a.inner.slice().reverse()], 0.6);
      const L = ([x, y]: Pt): Pt => {
        const [u, v] = rot(x * 0.8, y * 0.8, 0.52);
        return [W[0] + u, W[1] + v];
      };
      const F = [
        [31, 14, 24, 7.6, 62],
        [36, 5, 29, 8.2, 47],
        [38, -5, 31, 8.3, 32],
        [35, -15, 29, 8.0, 17],
      ];
      const back = through(
        [
          [-2, 17],
          [12, 20],
          [26, 20],
          [36, 12],
          [40, -4],
          [34, -20],
          [20, -22],
          [6, -19],
          [-4, -17],
        ],
        5,
      );
      F.forEach(([x, y, l, r, g], i) => {
        const f = finger(x, y, l, r, g, 9);
        S.mask(f.line.map(L), 0.72);
        S.line((i === 3 ? f.line.slice(3) : f.line).map(L), 3.9, 0.7 + 0.015 * i);
      });
      S.mask(back.concat([[2, 0]]).map(L), 0.72);
      S.line(back.slice(0, 13).map(L), 4.1, 0.68);
      S.line(
        through(
          [
            [43, -21.5],
            [34, -23],
            [20, -22],
            [6, -19],
            [-4, -17],
          ],
          6,
        ).map(L),
        4.1,
        0.68,
      );
      const c = cuff(a, 17.5, 1),
        c2 = cuff(a, 18, 11);
      S.mask([...c, ...c2.slice().reverse()], 0.6);
      S.line(a.outer, 4.6, 0.56);
      S.line(a.inner, 4.4, 0.6);
      S.line(c, 4.1, 0.66);
      S.line(c2, 2.8, 0.68);
      if (a.bend > 0.4) {
        const X0 = a.X;
        S.line([X0, [X0[0] - 7, X0[1] - 1], [X0[0] - 13, X0[1] + 1]], 3, 0.7);
      }
    }

    // head
    const tip = point(t),
      y01 = you(t),
      hx = X + ln * 1.12,
      hy = Y + up * 1.05 + pitch(t) * 3;
    const lx = clamp((tip[0] - 180) / 230, -1, 1) * 0.82,
      ly = clamp((tip[1] - 175) / 130, -0.75, 0.8);
    const puff = span(t, 6.75, 7.36, 0.2),
      blow = span(t, 7.36, 8.2, 0.08);
    const blink = Math.max(...[0.42, 2.47, 3.1, 4.9, 8.32, 9.75].map((a) => bump(t, a, 0.17))),
      shut = span(t, 6.78, 7.3, 0.14);
    head(S, {
      x: hx,
      y: hy,
      s: S0,
      roll: roll(t),
      yaw: yaw(t),
      pitch: pitch(t),
      thick: 0.97,
      bun: [bunX(t) * 0.6, bunY(t), bunX(t) * 0.8],
      look: [lerp(lx, 0, y01), lerp(ly, 0, y01)],
      lid: [Math.max(blink, shut, 0.3 * blow), Math.max(blink, shut, 0.3 * blow)],
      joy: [span(t, 5.3, 5.95, 0.1), span(t, 5.3, 5.95, 0.1)],
      brow: [browL(t), browR(t)],
      pupil: 6.4,
      wide: span(t, 4.96, 5.3, 0.1),
      blush: span(t, 5, 6.5, 0.3) + span(t, 8.5, 10, 0.3),
      mouth: {
        o: Math.max(blow, puff * 0.02),
        open: clamp(open(t)),
        w: puff > 0.3 ? 0.5 : 1 + 0.1 * open(t),
        lift: puff > 0.3 ? 0.2 : 1,
        side: span(t, 1.2, 2.4, 0.2) * -0.6 + span(t, 2.5, 4.3, 0.2) * 0.8,
      },
    });
    const keep = S.id;
    if (puff > 0.1)
      for (const s of [-1, 1]) {
        const c = [hx + s * 33 + yaw(t) * 10, hy - 32];
        S.line(
          through(
            [
              [c[0] - s * 3, c[1] - 8],
              [c[0] + s * 4 * puff, c[1]],
              [c[0] - s * 3, c[1] + 8],
            ],
            5,
          ),
          3 * puff,
          0,
          "blue",
        );
      }

    S.id = keep + 4;
    // her writing arm: shoulder, elbow under it, wrist behind the pen
    const g = turn(t) * RAD,
      K = 0.92,
      off = rot(-75 * K, -87 * K, g),
      W: Pt = [tip[0] - off[0], tip[1] - off[1]],
      P = J([229, 292]);
    const l1 = 116,
      l2 = 112,
      d = clamp(dist(P, W), 40, l1 + l2 - 1),
      base = Math.atan2(W[1] - P[1], W[0] - P[0]),
      A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
      E: Pt = [P[0] + Math.cos(base + A) * l1, P[1] + Math.sin(base + A) * l1];
    const a = sleeve(P, E, W, 24, 22, 17, [J([189, 255]), J([208, 262]), J([227, 270])], true);
    S.mask([...a.outer, ...a.inner.slice(6).reverse()], 0.6);
    const H = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x * K, y * K, g);
      return [W[0] + u, W[1] + v];
    };
    // marker, behind the finger and thumb
    const pen = (s: number, k: number): Pt => {
      const ax = [0.757, 0.653];
      return H([-75 + ax[0] * s - ax[1] * k, -87 + ax[1] * s + ax[0] * k]);
    };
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
    S.line(
      through(
        [
          [-13, 5],
          [-16, -8],
          [-19, -20],
        ],
        5,
      ).map(H),
      4.1,
      0.8,
    );
    S.line(
      through(
        [
          [26, -44],
          [25, -28],
          [18, -10],
          [14, 5],
        ],
        6,
      ).map(H),
      4.1,
      0.8,
    );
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
    S.line(
      through(
        [
          [-9, -8],
          [-3, -15],
          [0, -24],
        ],
        5,
      ).map(H),
      2.4,
      0.92,
    );
    const barrel = [pen(11, -5.6), pen(64, -6.2), pen(64, 6.2), pen(11, 5.6)];
    S.mask(barrel, 0.88, "blue");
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
    const c = cuff(a, 17.5, 1),
      c2 = cuff(a, 18, 11);
    S.mask([...c, ...c2.slice().reverse()], 0.6);
    S.line(a.outer, 4.6, 0.56);
    S.line(a.inner, 4.4, 0.6);
    S.line(c, 4.1, 0.66);
    S.line(c2, 2.8, 0.68);

    // the word
    const pulse = bump(t, 5.76, 0.26) + bump(t, 6.06, 0.26),
      pop = (p: Pt): Pt => [
        366 + (p[0] - 366) * (1 + 0.05 * pulse),
        165 + (p[1] - 165) * (1 + 0.07 * pulse) - 2 * pulse,
      ];
    if (t < BLOW + 0.02) {
      S.id = 500;
      WORD.forEach((l) => {
        ++S.id;
        if (t > l.a)
          S.add(
            ink(l.p.map(pop), 7.6, S.id, seed, 0, pace((t - l.a) / (l.b - l.a)), 0.8, 0.62),
            "blue",
          );
      });
    } else if (t < BLOW + 2.2) {
      const m = [hx + 14, hy - 34];
      S.add(ink(WORD[4].p, 7.6, 505, seed, smooth((t - BLOW - 0.06) / 0.5), 1, 0.8, 0.62), "blue");
      FLY.forEach((b, i) => {
        const u = clamp((t - BLOW - b.wait) / 1.45),
          k = 1 - Math.pow(1 - u, 2.4),
          sway = Math.sin(u * 7 + i * 1.7) * 9 * u;
        if (u >= 1) return;
        const c = [
            b.c[0] + b.to[0] * k + sway,
            b.c[1] + b.to[1] * k * 0.8 + (b.to[1] < 0 ? -14 : 10) * u * u,
          ],
          sz = (1 + 0.42 * k) * (1 - 0.25 * smooth((u - 0.6) / 0.4)),
          g3 = (b.to[2] * k * 1.1 + 7 * Math.sin(u * 8 + i)) * RAD,
          w = 7.6 * (1 - smooth((u - 0.5) / 0.5)) * (1 + 0.15 * k);
        b.l.forEach((p, n) =>
          S.add(
            ink(
              p.map(([x, y]): Pt => {
                const [a1, b1] = rot((x - b.c[0]) * sz, (y - b.c[1]) * sz, g3);
                return [c[0] + a1, c[1] + b1];
              }),
              w,
              501 + i * 4 + n,
              seed,
              0,
              1,
              0.8,
              0.62,
            ),
            "blue",
          ),
        );
        const z = smooth((u - 0.35) / 0.3) * (1 - smooth((u - 0.75) / 0.25));
        if (z > 0.02)
          for (const q of [0, 1, 2])
            star(
              S,
              c[0] + Math.cos(i * 2 + q * 2.1) * (16 + 34 * u),
              c[1] + Math.sin(i * 2 + q * 2.1) * (16 + 34 * u),
              (4.5 + q) * z,
              t * 60 + q * 30,
            );
      });
      [
        [-13, 0.8],
        [1, 1.15],
        [15, 0.85],
      ].forEach(([q, z], i) => {
        for (const n of [0, 1]) {
          const u = clamp((t - BLOW - 0.01 - i * 0.05 - n * 0.3) / 0.5);
          if (u <= 0 || u >= 1) continue;
          const e = [
            [0, 0],
            [30 * z, q * 0.3],
            [64 * z, q * 0.75 - 4],
            [92 * z, q * 1.1 + 2],
          ].map(([x, y]): Pt => {
            const [a1, b1] = rot(x, y, -0.14);
            return [m[0] + 14 + a1, m[1] + b1];
          });
          S.add(
            ink(
              through(e, 7),
              4.2 * Math.sin(u * Math.PI),
              610 + i,
              seed,
              clamp(u * 1.5 - 0.5),
              clamp(u * 1.6),
              0.5,
            ),
            "ink",
          );
        }
      });
    }
    // a small ring where the pen taps
    for (const q of [5.78, 6.08]) {
      const u = (t - q) / 0.34;
      if (u > 0 && u < 1)
        for (let k = 0; k < 3; k++) {
          const g2 = (-150 + k * 34) * RAD,
            r0 = 8 + 9 * u,
            r1 = r0 + 9 * (1 - u);
          S.add(
            ink(
              [
                [420 + Math.cos(g2) * r0, 220 + Math.sin(g2) * r0],
                [420 + (Math.cos(g2) * (r0 + r1)) / 2, 220 + (Math.sin(g2) * (r0 + r1)) / 2],
                [420 + Math.cos(g2) * r1, 220 + Math.sin(g2) * r1],
              ],
              3 * (1 - u * 0.6),
              640 + k,
              seed,
              0,
              1,
              0.3,
            ),
            "ink",
          );
        }
    }
    // a desk in front of her, with two books on it
    S.id = 860;
    desk(S, 12, 500, 508, 0.9);
    const books: [number, number, number, Fill][] = [
      [330, 452, 490, "blue"],
      [344, 440, 472, "bg"],
    ];
    for (const [x0, x1, y, fill] of books) {
      const cover = trace(
        `M${x1} ${y} L${x0 + 5} ${y} C${x0 - 3} ${y} ${x0 - 3} ${y + 17} ${x0 + 5} ${y + 17} L${x1} ${y + 17} L${x1} ${y}`,
      );
      S.mask(cover, 0.92, fill);
      S.line(cover, 3.8, 0.92, "ink", 0, 1, 0.9);
      S.line(
        [
          [x0 + 17, y + 1],
          [x0 + 16, y + 9],
          [x0 + 17, y + 16],
        ],
        2.6,
        0.95,
        fill === "blue" ? "white" : "blue",
        0,
        1,
        0.9,
      );
    }
    return S.layers;
  }
  return { T, still: 5.5, box: [-6, 26, 522, 502], scene };
}
