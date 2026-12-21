// She reads, catches you looking, hides behind the book and pops out with a laugh and a wink.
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
  bez,
  trace,
  through,
  sheet,
  star,
  LETTERS,
  desk,
  letter,
  type Film,
  type Letter,
  type Pt,
} from "./pen.ts";
import { track, spring, speed, type Key } from "./time.ts";

/* ---------- 1. she reads, catches you looking, hides, then pops out ---------- */
export function bookFilm(): Film {
  const DESK = 545;
  const T = 10,
    S0 = 1.12,
    X = 250,
    Y = 304;
  const sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  const down = sp(
    [
      [0, 0],
      [3.0, 0],
      [3.35, -0.07],
      [3.6, -0.05],
      [3.82, 1],
      [7.75, 1],
      [8.0, 1.05],
      [8.6, 0],
    ],
    2.3,
    0.5,
  ); // the book: 0 up at her nose, 1 lowered
  const duck = sp(
    [
      [0, 0],
      [2.45, 0],
      [2.6, -0.22],
      [3.0, -0.1],
      [3.35, 1],
      [3.62, 1.06],
      [3.85, -0.34],
      [4.7, -0.1],
      [7.6, -0.06],
      [8.4, 0.1],
      [9.1, 0],
    ],
    2.4,
    0.46,
  ); // her head: 1 hidden, <0 tall
  const roll = sp(
    [
      [0, 2.5],
      [2.4, 3],
      [2.62, 0],
      [3.4, 0],
      [3.9, -5],
      [5.0, -4],
      [5.7, 5],
      [6.9, 6],
      [7.4, 1],
      [8.6, 0],
      [9.6, 2.5],
    ],
    1.7,
    0.5,
  );
  const pitch = sp(
    [
      [0, 0.75],
      [2.45, 0.75],
      [2.6, -0.05],
      [3.4, 0.3],
      [3.85, -0.45],
      [4.6, 0],
      [6.2, 0],
      [6.4, 0.28],
      [6.8, 0],
      [7.55, 0.55],
      [8.1, 0.4],
      [8.5, 0],
      [9.2, 0],
      [9.5, 0.75],
    ],
    3,
    0.6,
  );
  const yaw = sp(
    [
      [0, -0.25],
      [1.05, 0.3],
      [1.2, -0.25],
      [2.3, 0.25],
      [2.6, 0],
      [4.2, 0],
      [5.7, 0.28],
      [6.9, 0.2],
      [7.5, 0],
      [9.3, 0],
      [T - 0.2, -0.25],
    ],
    2.6,
    0.7,
  );
  const lookX = track(T, [
    [0, -0.75],
    [0.95, 0.7],
    [1.12, -0.75],
    [1.2, -0.75],
    [2.2, 0.55],
    [2.46, 0.5],
    [2.54, 0],
    [9.3, 0],
    [9.42, -0.1],
    [9.75, -0.75],
  ]);
  const lookY = track(T, [
    [0, 0.72],
    [2.46, 0.75],
    [2.54, 0],
    [7.3, 0],
    [7.42, 0.8],
    [7.95, 0.8],
    [8.2, 0],
    [9.28, 0],
    [9.4, 0.7],
  ]);
  const lids = track(T, [
    [0, 0.5],
    [2.44, 0.5],
    [2.52, 0],
    [7.3, 0],
    [7.42, 0.45],
    [7.95, 0.45],
    [8.1, 0],
    [9.25, 0],
    [9.4, 0.5],
  ]);
  const browL = sp(
    [
      [0, 0],
      [2.45, 0],
      [2.58, 7],
      [3.2, 7],
      [3.45, 9],
      [3.9, 6],
      [5, 2],
      [6.15, 2],
      [6.3, -3],
      [6.7, 1],
      [7.4, 1],
      [8.3, 6],
      [9.2, 6],
      [9.45, 0],
    ],
    4,
    0.6,
  );
  const browR = sp(
    [
      [0, 0],
      [2.45, 0],
      [2.62, 7],
      [3.2, 7],
      [3.45, 9],
      [3.9, 6],
      [5, 2],
      [6.15, 2],
      [6.3, 7],
      [6.7, 2],
      [7.4, 1],
      [8.3, 6],
      [9.2, 6],
      [9.45, 0],
    ],
    4,
    0.6,
  );

  const bunX = spring(T, (t) => -roll(t - 0.02) * 1.1 - speed(roll, t) * 0.12, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(-speed(duck, t) * 3.2, -13, 13), 3, 0.3);
  const joyT = (t: number) => span(t, 3.95, 4.95, 0.12) + span(t, 6.95, 7.3, 0.1),
    wink = (t: number) => span(t, 6.24, 6.7, 0.1);
  const open = sp(
    [
      [0, 0],
      [3.75, 0],
      [3.95, 1.05],
      [4.7, 0.9],
      [5.1, 0.12],
      [5.35, 0],
      [6.8, 0],
      [6.95, 0.7],
      [7.3, 0.6],
      [7.5, 0],
    ],
    5,
    0.7,
  );
  const breathe = (t: number) => Math.sin((t * TAU) / 2.5);
  const BURST: [Letter, number, number, number][] = [
    ["A", 60, 268, 1.75],
    ["ö", 46, 168, 1.55],
    ["ß", 98, 78, 1.6],
    ["é", 398, 74, 1.6],
    ["ع", 452, 160, 1.95],
    ["ñ", 436, 264, 1.7],
  ];
  const SPARK = [
    [88, 214, 7],
    [140, 34, 6],
    [326, 36, 7],
    [470, 212, 6],
    [24, 226, 5],
    [420, 112, 5],
  ];

  function scene(t: number, seed = 0, intro = 1) {
    const S = sheet(seed, intro, 1.0),
      dn = down(t),
      dk = duck(t),
      br = breathe(t);
    const laugh = span(t, 3.95, 4.8, 0.15) + span(t, 6.95, 7.35, 0.1),
      shake = laugh * Math.sin(t * TAU * 4.2) * 2.4;
    const hy = Y + dk * 34 + br * 0.8 + shake * 0.6,
      bodyY = Y + dk * 22 + br * 1.3 + shake;
    // nothing of her reaches under the desk
    const B = (p: Pt): Pt => [X + (p[0] - 192) * S0, Math.min(bodyY + (p[1] - 300) * S0, DESK + 6)];
    // the book
    const bx = 250 + roll(t) * -0.6,
      by = 338 + dn * 56 + br * 1.2 + shake * 0.7,
      tilt = (-1.6 + 1.6 * Math.sin((t * TAU) / 5) + roll(t) * 0.25) * RAD,
      lay = clamp(dn, 0, 1.2),
      H = 184 - 50 * lay,
      W = 141 + 6 * lay,
      per = 10 + 5 * lay;
    const R = ([x, y]: Pt): Pt => {
      const [u, v] = rot(x, y, tilt);
      return [bx + u, by + v];
    };
    const cov = (s: number, u: number, v: number): Pt => {
      const b = 3.5 * Math.sin(u * Math.PI);
      return R([s * W * u, lerp(-H / 2 + per * u - b, H / 2 - per * 0.6 * u - b, v)]);
    };

    // arms: out of the shoulders, elbows low, hands on the covers
    const arms = [-1, 1].map((s) => {
      const drum = (k: number) => {
        const a = s < 0 ? [0.75, 1.95, 5.35] : [1.45, 5.55, 9.0];
        return a.reduce((m, q) => Math.max(m, bump(t, q + k * 0.075, 0.2)), 0);
      };
      const edge = R([s * (W + 3), H * 0.2 + 6 * lay]),
        turn = tilt + s * (0.1 + 0.14 * lay);
      const L = ([x, y]: Pt): Pt => {
        const [u, v] = rot(-s * x, y, turn);
        return [edge[0] + u, edge[1] + v];
      };
      const wrist = L([-30, 60]),
        sh = B([192 + s * 84, 366]),
        el: Pt = [250 + s * (194 + 10 * lay), 518 + br];
      return {
        s,
        L,
        drum,
        wrist,
        a: sleeve(sh, el, L([-31, 64]), 34, 31, 24, [
          B([192 + s * 34, 322]),
          B([192 + s * 56, 333]),
          B([192 + s * 79, 348]),
        ]),
      };
    });
    // the paper does not show through her
    S.mask(
      [
        B([174, 284]),
        B([208, 284]),
        B([210, 310]),
        B([226, 322]),
        ...arms[1].a.inner,
        ...arms[0].a.inner.slice().reverse(),
        B([158, 322]),
        B([172, 310]),
      ],
      0.5,
    );

    // jacket and neck
    S.line(trace("M174 284 C174 296 173 302 172 312").map(B), 4.8, 0.5);
    S.line(trace("M208 284 C208 294 209 302 210 312").map(B), 4.8, 0.5);
    S.line(trace("M172 312 L191 336 L210 312").map(B), 3.6, 0.55);
    S.line(trace("M158 322 C166 352 178 384 187 414 C189 440 189 460 189 516").map(B), 4.8, 0.6);
    S.line(trace("M226 322 C218 352 206 384 197 414 C195 440 195 460 195 516").map(B), 4.8, 0.62);
    S.line(trace("M158 322 C152 330 149 338 148 344 L165 350").map(B), 3.6, 0.6);
    S.line(trace("M226 322 C232 330 235 338 236 344 L219 350").map(B), 3.6, 0.62);

    for (const { a } of arms) {
      S.mask(a.skin, 0.7);
      S.line(a.outer, 4.8, 0.64);
    }

    // her head, over the collar and behind the book
    const jo = joyT(t),
      blink = Math.max(
        ...[2.78, 2.98, 5.35, 8.42, 8.72].map((a) => bump(t, a, 0.17)),
        bump(t, 3.72, 0.16),
        bump(t, 4.9, 0.16),
        bump(t, 7.25, 0.2),
      ),
      wk = wink(t);
    head(S, {
      x: X,
      y: hy,
      s: S0,
      roll: roll(t) + shake * 0.3,
      yaw: yaw(t),
      pitch: pitch(t),
      bun: [bunX(t) * 0.55, bunY(t), bunX(t) * 0.8],
      stretch: 1 + clamp(-speed(duck, t) * 0.012, -0.05, 0.05),
      look: [lookX(t), lookY(t)],
      lid: [Math.max(lids(t), blink, wk < 0.5 ? wk * 1.6 : 0), Math.max(lids(t), blink)],
      joy: [Math.max(jo, wk), jo],
      brow: [browL(t), browR(t)],
      wide: span(t, 2.52, 3.3, 0.1) + 0.6 * span(t, 8.2, 9.2),
      blush: span(t, 3.95, 7.5, 0.3),
      mouth: {
        open: clamp(open(t) * (1 - 0.22 * laugh * (0.5 + 0.5 * Math.sin(t * TAU * 4.2)))),
        w: 1 + 0.12 * jo,
        side: span(t, 5.9, 6.8, 0.25) * 0.8,
        lift: 1 + 0.15 * jo,
      },
    });

    // letters that jump out of it, wait round her, and go back in
    BURST.forEach(([ch, lx, ly, sz], i) => {
      const u = clamp((t - 3.86 - i * 0.045) / 0.75),
        q = clamp((t - 7.42 - (5 - i) * 0.05) / 0.5);
      if (u <= 0 || q >= 1) return;
      const k = 1 - Math.pow(1 - u, 3),
        back = q * q * (3 - 2 * q),
        x0 = 250 + (lx - 250) * 0.28,
        y0 = by - H / 2 + 20,
        arc = 46 * Math.sin(u * Math.PI) * (1 - u * 0.5);
      const float = [2.5 * Math.sin(t * 1.7 + i * 2), 4 * Math.sin(t * 2.1 + i * 1.3)];
      const x = lerp(lerp(x0, lx + float[0], k), x0, back),
        y = lerp(lerp(y0, ly + float[1], k) - arc, y0, back);
      const g =
        sz *
        (k < 1 ? clamp(u * 3) * (1 + 0.22 * Math.sin(clamp(u * 1.15) * Math.PI)) : 1) *
        (1 - 0.8 * back);
      letter(
        S,
        ch,
        x,
        y,
        g,
        14 * Math.sin(t * 1.3 + i * 1.9) + (1 - k) * (i % 2 ? 160 : -160) + back * 90,
        4.6 * clamp((g / sz) * 1.3),
        "blue",
        700 + i * 5,
      );
    });
    SPARK.forEach(([x, y, r], i) => {
      const a = clamp((t - 3.98 - i * 0.06) / 0.4) * (1 - clamp((t - 7.1 - i * 0.05) / 0.4));
      star(S, x, y, r * a * (1 + 0.25 * Math.sin(t * 5 + i * 2)), t * 40 + i * 30);
    });

    // pages, then the covers
    const lift = 5 + 15 * lay;
    for (const s of [-1, 1]) {
      const pg = (k: number) => {
        const o: Pt[] = [],
          a = R([0, -H / 2 + 2]),
          b = R([s * (W - 7 - k * 3), -H / 2 + per - 3]);
        bez(
          a,
          R([s * W * 0.16, -H / 2 - lift * (1.5 - k * 0.32)]),
          R([s * W * 0.62, -H / 2 - lift * (0.55 - k * 0.16)]),
          b,
          o,
          6,
        );
        return [a, ...o];
      };
      S.mask([...pg(0), cov(s, 1, 0.3), cov(s, 0, 0.3)], 0.8);
      S.line(pg(0), 3.8, 0.8);
      S.line(pg(1), 2.4 * smooth(lay * 1.4 - 0.3), 0.8);
      S.line(pg(2), 2.2 * smooth(lay * 1.4 - 0.3), 0.8);
    }
    const side = (s: number) => {
      const o: Pt[] = [];
      for (let i = 0; i <= 12; i++) o.push(cov(s, (i / 12) * 0.985, 0));
      o.push(cov(s, 1, 0.03));
      for (let i = 1; i < 8; i++) o.push(cov(s, 1, i / 8));
      o.push(cov(s, 1, 0.97));
      for (let i = 12; i >= 0; i--) o.push(cov(s, (i / 12) * 0.985, 1));
      return o;
    };
    for (const s of [-1, 1]) S.fill(side(s), "blue", 0.82);
    S.mask(
      [
        cov(-1, 0.06, 0.004),
        cov(1, 0, 0),
        cov(1, 0.06, 0.004),
        cov(1, 0.06, 0.996),
        cov(1, 0, 1),
        cov(-1, 0.06, 0.996),
      ],
      0.82,
      "blue",
    );
    for (const s of [-1, 1]) {
      S.line(side(s), 4.8, 0.8);
      const fr = [
          [0.17, 0.1],
          [0.88, 0.1],
          [0.88, 0.9],
          [0.17, 0.9],
          [0.17, 0.1],
        ].map(([u, v]) => cov(s, u, v)),
        ln: Pt[] = [];
      for (let i = 0; i < 4; i++)
        ln.push(...[0, 0.2, 0.4, 0.6, 0.8].map((k) => mix(fr[i], fr[i + 1], k)));
      ln.push(fr[0]);
      S.line(ln, 2.2, 0.9, "white");
      S.line(
        [0, 0.25, 0.5, 0.75, 1].map((v) => cov(s, 0.06, v)),
        2.6,
        0.9,
        "white",
      );
      LETTERS[s < 0 ? "ع" : "A"].forEach((l) =>
        S.line(
          l.map(([p, q]) => cov(s, 0.43 + s * p * 0.0225, 0.4 + q * 0.021)),
          7,
          0.92,
          "white",
        ),
      );
    }

    // hands over the covers: four fingers each, the thumbs are inside with the pages
    for (const { s, L, drum, a } of arms) {
      const F = [
        [-7, 30, 31, 9.4, 9],
        [-3, 11, 42, 10.4, 1],
        [-3, -9, 46, 10.8, -6],
        [-7, -29, 41, 10.6, -15],
      ]; // little finger first, each over the next
      const back = through(
        [
          [-4, 40],
          [-9, 52],
          [-13, 66],
          [-48, 66],
          [-49, 48],
          [-46, 22],
          [-38, -6],
          [-26, -29],
          [-8, -41],
        ],
        6,
      );
      S.mask(
        back
          .concat([
            [2, -30],
            [2, 30],
          ])
          .map(L),
        0.86,
      );
      F.forEach(([x, y, l, r, g], i) => {
        const d = drum(3 - i),
          f = finger(x, y, l * (1 - 0.1 * d), r, g - 13 * d, 3.5 + 7 * d);
        S.mask(f.line.map(L), 0.86);
        S.line(f.line.slice(1, -1).map(L), 4.3, 0.84 + i * 0.02);
        const m = f.mid[5];
        const knuckle: Pt[] = [
          [m[0] - 1, m[1] - r * 0.42],
          [m[0] + 1.4, m[1]],
          [m[0] - 1, m[1] + r * 0.3],
        ];
        if (i) S.line(knuckle.map(L), 1.9, 0.95);
      });
      S.mask(
        [
          ...through(
            [
              [-4, 40],
              [-9, 52],
              [-13, 66],
              [-48, 66],
              [-49, 48],
              [-46, 22],
              [-38, -6],
              [-26, -29],
              [-10, -40],
            ],
            6,
          ),
          [-6, -20] as Pt,
          [-3, 10] as Pt,
        ].map(L),
        0.86,
      );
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
      S.line(
        through(
          [
            [-47, 68],
            [-49, 48],
            [-46, 22],
            [-38, -6],
            [-26, -29],
            [-6, -41],
          ],
          7,
        ).map(L),
        4.5,
        0.84,
      );
      // the sleeve over the wrist
      const c = cuff(a, 25),
        c2 = cuff(a, 25.5, 14);
      S.mask([...c, ...c2.slice().reverse()], 0.8);
      S.mask([...a.outer.slice(-14), ...a.inner.slice(-8).reverse()], 0.7);
      S.line(a.outer.slice(-22), 4.8, 0.7);
      S.line(a.inFore, 4.6, 0.72);
      S.line(c, 4.4, 0.76);
      S.line(c2, 3, 0.78);
    }
    S.id = 860;
    desk(S, 6, 494, DESK, 0.9);
    return S.layers;
  }
  return { T, still: 5.6, box: [0, 26, 500, 540], scene };
}
