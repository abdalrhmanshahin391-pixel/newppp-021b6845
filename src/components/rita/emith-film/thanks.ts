// Emith says thank you (the home page's thanks to Cartesia). She stands on the words, small and whole,
// with flowers in her hand: she holds them out to her left, where the logo is, bows with a hand on her
// heart, smells them beside her cheek, lifts them up, and stands as she began. Her face is never covered. Worked out for a moment t, like her other
// films; (0, 0) is the ground between her shoes.
import {
  RAD,
  TAU,
  bump,
  clamp,
  disc,
  mod,
  rot,
  sheet,
  smooth,
  span,
  through,
  trace,
  type Fill,
  type Film,
  type Pt,
  type Sheet,
} from "./pen.ts";
import { speed, spring, track, type Key } from "./time.ts";
import { figure } from "./visit.ts";

/** Seconds of one thank-you, and the moments in it: she offers the flowers, bows, smells, cheers. */
export const THANKS = 10;
const OFFER = 1.2,
  BOW = 2.1,
  RISE = 3.5,
  SMELL = 4.9,
  CHEER = 7.0,
  REST = 8.7;

/* ---------- the flowers ---------- */
/** Each flower over the paper: place, size, turn, colour. The ones behind come first. */
const FLOWERS: [number, number, number, number, Fill][] = [
  [-27, -57, 17, 10, "sky"],
  [27, -60, 17, 40, "blue"],
  [0, -76, 19, 0, "bg"],
  [-13, -46, 18, 25, "blue"],
  [15, -43, 17, 55, "sky"],
];
function flower(
  S: Sheet,
  at: (p: Pt) => Pt,
  [x, y, r, turn, fill]: (typeof FLOWERS)[number],
  k: number,
) {
  const ring: Pt[] = [];
  for (let i = 0; i <= 50; i++) {
    const a = (i / 50) * TAU,
      q = r * (0.66 + 0.38 * Math.abs(Math.sin(a * 2.5)) ** 0.7),
      [u, v] = rot(q, 0, a + turn * RAD);
    ring.push(at([x + u, y + v]));
  }
  S.mask(ring, 0.5, fill);
  S.line(ring, 2.7 * k, 0.5, "ink", 0, 1, 0.9);
  const heart = disc(0, 0, r * 0.27).map(([u, v]) => at([x + u, y + v]));
  S.mask(heart, 0.6, fill === "bg" ? "blue" : "white");
  S.line([...heart, heart[0]], 2 * k, 0.6, "ink", 0, 1, 1);
}
/** Where her fist closes: on the ribbon, this far down the paper. */
const GRIP = 15;
function bouquet(S: Sheet, hand: Pt, turn: number, k: number) {
  const at = ([x, y]: Pt): Pt => {
    const [u, v] = rot(x, y - GRIP, turn * RAD);
    return [hand[0] + u, hand[1] + v];
  };
  S.id = 600;
  for (const [x, lean] of [
    [-4, -9],
    [0, 1],
    [4, 10],
  ])
    S.line([at([x, 20]), at([lean, 46])], 3 * k, 0.46);
  // two leaves, then the flowers, then the paper they stand in
  for (const s of [-1, 1]) {
    const leaf = through(
      [
        [s * 12, -22],
        [s * 38, -34],
        [s * 50, -56],
        [s * 30, -50],
        [s * 12, -22],
      ].map((p) => at(p as Pt)),
      5,
    );
    S.mask(leaf, 0.48, "ink");
    S.line(leaf, 2.4 * k, 0.48, "ink", 0, 1, 0.9);
  }
  for (const one of FLOWERS) flower(S, at, one, k);
  const paper = through(
    [
      [-5, 28],
      [-20, -4],
      [-33, -33],
      [-18, -27],
      [-2, -34],
      [15, -27],
      [33, -35],
      [20, -4],
      [5, 28],
    ].map((p) => at(p as Pt)),
    5,
  );
  S.mask(paper, 0.55, "mist");
  S.line([...paper, paper[0]], 3.2 * k, 0.55, "ink", 0, 1, 0.9);
  S.line([at([-2, -31]), at([-3, 4])], 2 * k, 0.6);
  const band: Pt[] = [
    at([-13, 9]),
    at([0, 13]),
    at([13, 9]),
    at([10, 17]),
    at([0, 20]),
    at([-10, 17]),
  ];
  S.mask(band, 0.6, "blue");
}
const HEART = trace(
  "M0 9 C-5 4 -13 0 -12 -7 C-11 -13 -3 -13 0 -6 C3 -13 11 -13 12 -7 C13 0 5 4 0 9",
  2,
);

/* ---------- the film ---------- */
/** Her upper arm, and her forearm to the wrist. */
const BONE = 43;
/** An arm from the two ways its bones point: degrees outward from straight down. */
function bones(upper: number, fore: number): { elbow: Pt; wrist: Pt } {
  const a = upper * RAD,
    b = fore * RAD,
    elbow: Pt = [28 + BONE * Math.sin(a), 9 + BONE * Math.cos(a)];
  return { elbow, wrist: [elbow[0] + BONE * Math.sin(b), elbow[1] + BONE * Math.cos(b)] };
}
/** Where her arms are, from the middle of her shoulders, outward and down; `turn` tips the flowers. */
export type Arms = Record<"holding" | "free", ReturnType<typeof bones>> & { turn: number };
/** thick: a fuller pen where she is drawn smaller. */
export function thanksFilm(thick = 1): Film & { arms: (t: number) => Arms } {
  const T = THANKS,
    k = thick,
    sp = (keys: Key[], hz: number, d: number) => spring(T, track(T, keys), hz, d);
  /* Her arms move by their bones, not by where the hands are, so they can only fold the way arms do:
     the elbow swings under the shoulder, and the forearm turns on the elbow. Degrees outward: the upper
     arms and the free forearm from straight down, the forearm with the flowers, and the flowers
     themselves, from straight up. */
  /* the arm with the flowers: [time, upper arm, forearm, flowers] */
  const ARM: [number, number, number, number][] = [
    [0, 12, 76, 4],
    [OFFER - 0.1, 12, 76, 4],
    [OFFER + 0.5, 44, 80, 14],
    [RISE + 0.5, 44, 80, 14],
    [SMELL - 0.1, 14, 62, 16],
    [SMELL + 1.3, 14, 60, 16],
    [CHEER - 0.25, 10, 76, 6],
    [CHEER + 0.2, 52, 36, 14],
    [CHEER + 1.1, 52, 36, 14],
    [REST, 12, 74, 4],
    [REST + 0.5, 12, 76, 4],
  ];
  const [upper, fore, flowers] = [1, 2, 3].map((j) =>
    sp(
      ARM.map((a): Key => [a[0], a[j]]),
      2.6,
      0.72,
    ),
  );
  /* her free arm: [time, upper arm, forearm]; below 0 it goes in front of her */
  const FREE: [number, number, number][] = [
    [0, 17, -6],
    [OFFER + 0.1, 17, -6],
    [BOW, 22, -112],
    [RISE + 0.5, 22, -112],
    [SMELL - 0.1, 17, -6],
    [CHEER - 0.25, 16, -10],
    [CHEER + 0.04, 4, 90],
    [CHEER + 0.34, 46, 166],
    [CHEER + 1.1, 46, 166],
    [CHEER + 1.38, 2, 90],
    [REST + 0.05, 17, -6],
    [REST + 0.5, 17, -6],
  ];
  const [freeUpper, freeFore] = [1, 2].map((j) =>
    sp(
      FREE.map((a): Key => [a[0], a[j]]),
      2.8,
      0.74,
    ),
  );
  const bow = sp(
    [
      [0, 0],
      [BOW - 0.1, 0],
      [BOW + 0.5, 1],
      [RISE - 0.3, 1],
      [RISE + 0.35, 0],
    ],
    2.4,
    0.8,
  );
  const crouch = sp(
    [
      [0, 0],
      [CHEER - 0.3, 0],
      [CHEER - 0.1, 0.5],
      [CHEER + 0.08, -0.15],
      [CHEER + 0.42, 0.45],
      [CHEER + 0.8, 0],
    ],
    4.4,
    0.62,
  );
  const tilt = sp(
    [
      [0, 1],
      [OFFER, 1],
      [OFFER + 0.5, -4],
      [BOW + 0.5, -7],
      [RISE + 0.4, -3],
      [SMELL, 2],
      [SMELL + 1.3, 1],
      [CHEER + 0.3, -2],
      [REST, 2],
    ],
    2,
    0.6,
  );
  const roll = sp(
    [
      [0, 4],
      [0.9, 1],
      [OFFER + 0.4, -5],
      [BOW + 0.5, -9],
      [RISE + 0.4, -6],
      [SMELL + 0.1, -9],
      [SMELL + 1.3, -6],
      [CHEER + 0.2, 6],
      [CHEER + 0.7, -5],
      [CHEER + 1.1, 5],
      [REST + 0.4, 3],
    ],
    1.9,
    0.55,
  );
  const yaw = sp(
    [
      [0, 0],
      [OFFER - 0.1, 0],
      [OFFER + 0.3, -0.65],
      [RISE + 0.9, -0.6],
      [SMELL, -0.35],
      [SMELL + 1.3, -0.3],
      [CHEER - 0.2, 0],
      [REST, 0.1],
    ],
    2.6,
    0.7,
  );
  const pitch = sp(
    [
      [0, 0],
      [OFFER, 0.1],
      [BOW - 0.1, 0],
      [BOW + 0.5, 1],
      [RISE - 0.3, 1],
      [RISE + 0.35, -0.1],
      [SMELL - 0.1, 0.1],
      [SMELL + 0.3, 0.75],
      [SMELL + 1.2, 0.7],
      [CHEER - 0.1, 0],
      [CHEER + 0.3, -0.35],
      [REST, 0],
    ],
    2.6,
    0.65,
  );
  const lookX = track(T, [
      [0, 0],
      [OFFER - 0.15, 0],
      [OFFER + 0.05, -0.85],
      [RISE + 1, -0.85],
      [SMELL - 0.2, -0.4],
      [SMELL + 1.3, -0.4],
      [CHEER - 0.1, 0],
    ]),
    lookY = track(T, [
      [0, 0],
      [OFFER + 0.1, 0.1],
      [BOW + 0.4, 0.5],
      [RISE + 0.4, 0],
      [SMELL, 0.8],
      [SMELL + 1.3, 0.6],
      [CHEER, -0.1],
      [REST, 0],
    ]);
  const grin = sp(
    [
      [0, 0.1],
      [OFFER, 0.1],
      [OFFER + 0.4, 0.75],
      [BOW + 0.2, 0.3],
      [RISE, 0.1],
      [RISE + 0.5, 0.7],
      [SMELL, 0],
      [SMELL + 1.3, 0.1],
      [CHEER + 0.05, 1],
      [CHEER + 1.2, 0.8],
      [REST + 0.2, 0.1],
    ],
    5,
    0.7,
  );
  const sway = spring(T, (t) => clamp(-speed(fore, t, 0.03) * 0.05, -10, 10), 2, 0.32),
    arms = (t: number): Arms => ({
      holding: bones(upper(t), 180 - fore(t)),
      free: bones(
        freeUpper(t),
        freeFore(t) + 12 * span(t, CHEER + 0.15, CHEER + 1.15, 0.12) * Math.sin(t * TAU * 2.2),
      ),
      turn: sway(t) - flowers(t),
    }),
    bunX = spring(T, (t) => -roll(t - 0.02) * 0.8, 2.6, 0.28),
    bunY = spring(T, (t) => clamp(-speed(pitch, t, 0.03) * 1.6, -12, 12), 3.1, 0.28),
    hem = spring(T, (t) => clamp(speed(crouch, t, 0.03) * 0.5, -4, 8), 3, 0.35);

  function scene(time: number, seed = 0, intro = 1) {
    const t = mod(time, T),
      S = sheet(seed, intro, 0.5),
      down = crouch(t),
      low = clamp(bow(t), 0, 1.1),
      hop = 30 * bump(t, CHEER + 0.04, 0.36),
      idle = Math.sin((t * TAU) / (T / 4)),
      hip: Pt = [
        tilt(t) * 0.5 + 5 * low,
        -130 + 46 * clamp(down, -0.2, 1) + 7 * low + idle * 0.5 - hop,
      ];
    // what she stands on is the word under her: a short line says where
    S.id = 20;
    S.line(trace("M-58 2 C-20 -1 20 4 62 1", 6), 4 * k, 0, "ink", 0, 1, 0.3);
    const foot = (s: number): Pt => [s * 15, -15 - hop];
    const blink = Math.max(...[0.5, 1.15, 4.2, 6.5, 8.6, 9.5].map((a) => bump(t, a, 0.17))),
      shut = span(t, BOW + 0.15, RISE - 0.1, 0.25),
      glad = span(t, SMELL + 0.25, SMELL + 1.35, 0.15) + span(t, CHEER + 0.05, REST - 0.2, 0.12);
    const { holding, free, turn } = arms(t);
    const chin = figure(
      S,
      {
        hip,
        lean: tilt(t),
        stretch: 1 - 0.05 * clamp(down) - 0.1 * low,
        feet: [foot(-1), foot(1)],
        hang: [hop / 60, hop / 60],
        hands: [holding.wrist, free.wrist],
        elbows: [holding.elbow, free.elbow],
        open: [0, span(t, CHEER, REST - 0.3, 0.15)],
        hem: hem(t),
        sit: 0,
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
          lid: [Math.max(blink, shut), Math.max(blink, shut)],
          joy: [glad, glad],
          brow: [3 + 4 * glad, 3 + 4 * glad],
          blush: 0.25 + 0.75 * span(t, BOW, REST, 0.5),
          mouth: { open: clamp(grin(t)), w: 1.1 },
        },
      },
      k,
      { hand: 0, draw: (grip) => bouquet(S, grip, turn, k) },
    );
    // while she bows, two small hearts go over to the logo's side
    [0, 0.55].forEach((late, i) => {
      const u = (t - BOW - 0.35 - late) / 2.1;
      if (u <= 0 || u >= 1) return;
      const size = (i ? 0.95 : 1.35) * smooth(u / 0.16) * (1 - smooth((u - 0.7) / 0.3)),
        x = chin[0] - 92 - 44 * u - 24 * i + 6 * Math.sin(u * 7 + i),
        y = -268 - 92 * u + 20 * i;
      S.fill(
        HEART.map(([a, b]): Pt => {
          const [v, w] = rot(a * size, b * size, 0.22 * Math.sin(u * 8 + i * 2));
          return [x + v, y + w];
        }),
        "blue",
      );
    });
    return S.layers;
  }
  return { T, still: 2.75, box: [-196, -412, 310, 420], scene, arms };
}
