// The library's top scene (Dec 2026, the owner's pick): a young man in a plain brown robe stands on a
// dune at night, a blue book in his hand, looking up at one star. Our own drawing, in Emith's pen
// (rita/emith-film/pen.ts), on one canvas. How his robe moves was worked out ahead (a figure from
// the CC0 MakeHuman base in simulated cloth, turned into a few pen lines and flat shapes): 192
// pictures, 24 a second, 8 seconds that close on themselves, in public/media/library/desert-star.json.
// The ground, the sand, the star, his face, his hair and the field of marks are drawn here.
// `scene(figure)` gives draw(context, seconds, view); LibraryStar.tsx puts it on the page.
import {
  ink,
  noise,
  lerp,
  clamp,
  smooth,
  through,
  rot,
  hash,
  mod,
  RAD,
  TAU,
  type Pt,
} from "../../rita/emith-film/pen.ts";

/** One picture of him: f = flat shapes by colour, l = pen lines (part, weight, points), m = marks on
 * his head. Points are half units, each one a step from the one before. */
export type Frame = {
  f: [string, number[][]][];
  l: [string, number, number[]][];
  m: [number, number][];
};
export type Figure = Frame[];
/** Seconds: one loop, and the moment before it in which the scene draws itself. */
export const LOOP = 8;
export const INTRO = 3.4;
export const FPS = 24;
const COLORS = {
  page: "#0c0c10",
  line: "#f6f4ee",
  cloth: "#6c4430",
  shade: "#38231a",
  light: "#906247",
  hair: "#0c0c10",
  beard: "#4a2d1e",
  boot: "#241813",
  book: "#2b6df0",
  star: "#ffffff",
  glow: "#a9c4ff",
};
const FOOT: Pt = [575, 1020];
type Ctx = CanvasRenderingContext2D;
/** The part of a context that he and the ground are drawn with, so a pad can take its place. */
type Pad = Pick<
  Ctx,
  | "globalAlpha"
  | "fillStyle"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "closePath"
  | "arc"
  | "createLinearGradient"
> & { fill(shape?: Path2D | CanvasFillRule): void };
type Stroke = { path: Path2D; fill: Ctx["fillStyle"]; alpha: number; rule: CanvasFillRule };

/** Writes down what is drawn on it, ready to be drawn again without working any line out twice. */
class Pages implements Pad {
  globalAlpha = 1;
  fillStyle: Ctx["fillStyle"] = COLORS.line;
  readonly strokes: Stroke[] = [];
  private path = new Path2D();
  private readonly context: Ctx;
  constructor(context: Ctx) {
    this.context = context;
  }
  beginPath() {
    this.path = new Path2D();
  }
  moveTo(x: number, y: number) {
    this.path.moveTo(x, y);
  }
  lineTo(x: number, y: number) {
    this.path.lineTo(x, y);
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number) {
    this.path.quadraticCurveTo(a, b, x, y);
  }
  closePath() {
    this.path.closePath();
  }
  arc(x: number, y: number, r: number, from: number, to: number) {
    this.path.arc(x, y, r, from, to);
  }
  createLinearGradient(a: number, b: number, x: number, y: number) {
    return this.context.createLinearGradient(a, b, x, y);
  }
  fill(shape?: Path2D | CanvasFillRule) {
    this.strokes.push({
      path: typeof shape === "object" ? shape : this.path,
      fill: this.fillStyle,
      alpha: this.globalAlpha,
      rule: shape === "evenodd" ? "evenodd" : "nonzero",
    });
  }
}
/** Where things stand: canvas size, his scale, his feet, the star, his height, and where the words begin. */
export type View = {
  w: number;
  h: number;
  s: number;
  x: number;
  y: number;
  star: Pt;
  tall: number;
  words: number;
};

/** Lays the picture out in the top `art` pixels of a w × h canvas; the dune sinks into the page's
 * black there, so the words can begin right under it. He looks up at the star at about 37°. */
export function layout(w: number, h: number, art: number): View {
  const wide = clamp((w / art - 0.8) / 1.0);
  const tall = Math.min(art * lerp(0.4, 0.43, wide), w * 0.56); // his height on the canvas
  const s = tall / 960;
  const y = art * 0.8;
  const headY = y - 890 * s,
    top = Math.max(art * lerp(0.17, 0.15, wide), headY - w * 0.5 * Math.tan(37 * RAD));
  const dx = (headY - top) / Math.tan(37 * RAD);
  const x = w / 2 - dx * 0.5 + lerp(110, 12, wide) * s;
  return { w, h, s, x, y, star: [x + dx, top], tall, words: art };
}

/* ---------- the ground, in his own units, measured from his feet ---------- */
const RIDGE: Pt[] = through(
  [
    [-9000, 1500],
    [-6200, 1010],
    [-4300, 800],
    [-3000, 640],
    [-2050, 440],
    [-1350, 235],
    [-760, 92],
    [-300, 22],
    [0, 2],
    [190, 2],
    [420, 40],
    [820, 170],
    [1350, 330],
    [2000, 440],
    [2900, 500],
    [3800, 610],
    [5000, 860],
    [6600, 1000],
    [9000, 1400],
  ],
  14,
);
const FAR1: Pt[] = through(
  [
    [-9000, -60],
    [-6500, -260],
    [-5200, -100],
    [-3900, -300],
    [-2900, -90],
    [-1700, -20],
    [-500, -110],
    [700, -50],
    [1700, -230],
    [2450, -390],
    [3000, -330],
    [3700, -140],
    [4700, -60],
    [6200, -320],
    [9000, -80],
  ],
  14,
);
const FAR2: Pt[] = through(
  [
    [-9000, 420],
    [-6000, 200],
    [-4600, 60],
    [-3700, 120],
    [-2700, 190],
    [-1900, 70],
    [-1100, 40],
    [-300, 90],
    [600, 60],
    [1300, 120],
    [2100, 60],
    [2900, -120],
    [3500, -60],
    [4300, 120],
    [5600, 260],
    [9000, 420],
  ],
  14,
);
const EDGE: Pt[] = through(
  [
    [205, 4],
    [330, 60],
    [372, 130],
    [300, 220],
    [120, 320],
    [-60, 430],
    [-90, 560],
    [90, 700],
    [420, 830],
    [700, 960],
    [760, 1120],
    [560, 1320],
    [400, 1500],
  ],
  12,
); // the sharp crest coming down to us
const yOn = (line: Pt[], x: number) => {
  let i = 1;
  while (i < line.length - 1 && line[i][0] < x) i++;
  const a = line[i - 1],
    b = line[i];
  return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1)));
};

export function scene(
  fig: Figure,
  canvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
) {
  const pts = fig.map((F) => ({
    f: F.f.map(([k, cs]) => [k, cs.map(open)] as const),
    l: F.l.map(([n, w, p]) => [n, w, open(p)] as const),
    m: F.m,
  }));
  function open(a: number[]): Pt[] {
    const o: Pt[] = [];
    let x = 0,
      y = 0;
    for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 2, (y += a[i + 1]) / 2]);
    return o;
  }

  const shape = (c: Pad, p: Pt[]) => {
    // a closed shape with its corners eased, never by more than the pen would
    const n = p.length,
      to = (a: Pt, b: Pt): Pt => {
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          k = Math.min(0.5, 11 / d);
        return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      };
    const s0 = to(p[0], p[n - 1]);
    c.moveTo(s0[0], s0[1]);
    for (let i = 0; i < n; i++) {
      const e = to(p[i], p[(i + 1) % n]),
        g = to(p[(i + 1) % n], p[i]);
      c.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]);
      c.lineTo(g[0], g[1]);
    }
    c.closePath();
  };
  const pen = (
    c: Pad,
    p: Pt[],
    w: number,
    id: number,
    seed: number,
    amp: number,
    b = 1,
    a = 0,
    taper = 0.45,
  ) => {
    const d = ink(p, w, id, seed, a, b, amp, taper);
    if (d) c.fill(new Path2D(d));
  };

  /* ---------- him ---------- */
  const m0 = pts[0].m;
  const headMove = (m: [number, number][]) => {
    // how the head has turned since the first picture
    let ax = 0,
      ay = 0,
      bx = 0,
      by = 0;
    const n = m.length;
    m0.forEach((p, i) => {
      ax += p[0] / n;
      ay += p[1] / n;
      bx += m[i][0] / n;
      by += m[i][1] / n;
    });
    let s = 0,
      k = 0;
    m0.forEach((p, i) => {
      const x = p[0] - ax,
        y = p[1] - ay,
        u = m[i][0] - bx,
        v = m[i][1] - by;
      s += x * v - y * u;
      k += x * u + y * v;
    });
    const a = Math.atan2(s, k);
    return (p: Pt): Pt => {
      const [u, v] = rot(p[0] - ax, p[1] - ay, a);
      return [u + bx, v + by];
    };
  };
  // wind on the hair: t in loop time, every wave closes on itself
  const gust = (t: number, ph: number, k = 1) =>
    Math.sin((TAU * 3 * t) / LOOP + ph) * 0.6 + Math.sin((TAU * 7 * t) / LOOP + ph * 1.7) * 0.4 * k;

  function man(c: Pad, t: number, seed: number, intro: number, s: number) {
    const F = pts[Math.floor(mod(t, LOOP) * FPS + 1e-6) % pts.length];
    const W = Math.max(8.2, 2.1 / s),
      amp = Math.min(2.2, 0.42 / s);
    const inked = smooth((intro - 0.55) / 0.35),
      drawn = (o: number) => (intro >= 1 ? 1 : smooth((intro - 0.12 - o * 0.4) / 0.34));
    // his own ground first, so the dunes never show through him
    c.globalAlpha = inked;
    for (const [k, cs] of F.f) {
      c.fillStyle = COLORS[k as keyof typeof COLORS] ?? COLORS.page;
      c.beginPath();
      cs.forEach((p) => shape(c, p));
      c.fill("evenodd");
    }
    c.globalAlpha = 1;
    c.fillStyle = COLORS.line;
    F.l.forEach(([n, w, p], i) => {
      if (p.length < 2) return;
      const top = p.reduce((q, r) => Math.min(q, r[1]), 1e9),
        inner = n.endsWith(".in");
      const q = through(p, 3);
      pen(
        c,
        q,
        W * w * (n === "head" ? 0.66 : n === "hand" ? 0.8 : inner ? 0.8 : 1),
        20 + i,
        seed,
        amp * (n === "hand" || n === "head" ? 0.5 : 1),
        drawn(1 - top / 1050),
        0,
        inner ? 0.2 : 0.5,
      );
    });
    // the book: its spine, the edge of its pages, and his star on the cover
    const kb = drawn(0.6);
    pen(
      c,
      through(
        [
          [452, 606],
          [447.5, 656],
          [444, 702],
        ],
        6,
      ),
      W * 0.34,
      300,
      seed,
      amp * 0.4,
      kb,
      0,
      0.3,
    );
    pen(
      c,
      through(
        [
          [523.5, 584],
          [518, 648],
          [512.5, 709],
        ],
        6,
      ),
      W * 0.34,
      301,
      seed,
      amp * 0.4,
      kb,
      0,
      0.3,
    );
    if (kb > 0.6) {
      c.beginPath();
      const R = 19;
      [
        [0, -1.25],
        [0.14, -0.14],
        [0.85, 0],
        [0.14, 0.14],
        [0, 1.25],
        [-0.14, 0.14],
        [-0.85, 0],
        [-0.14, -0.14],
      ].forEach(([x, y], i) => {
        const [u, w] = rot(x * R, y * R, 0.075);
        if (i) c.lineTo(481 + u, 652 + w);
        else c.moveTo(481 + u, 652 + w);
      });
      c.fill();
    }
    head(c, t, seed, F.m, W, amp, inked, drawn(0.95));
  }

  function head(
    c: Pad,
    t: number,
    seed: number,
    m: [number, number][],
    W: number,
    amp: number,
    inked: number,
    k: number,
  ) {
    if (k <= 0) return;
    const at = headMove(m),
      L = (p: Pt[], n = 6) => through(p, n).map(at),
      a2 = amp * 0.45;
    const line = (p: Pt[], w: number, id: number, taper = 0.35) =>
      pen(c, p, w, id, seed, a2, k, 0, taper);
    const g = (ph: number, r: number) => gust(t, ph) * r;
    // beard: short, along the jaw, round the mouth
    const beard: Pt[] = [
      [521, 128],
      [520, 141],
      [527, 153],
      [541, 162],
      [558, 166],
      [576, 166],
      [591, 161],
      [600, 152],
      [601.5, 144],
      [597, 138.5],
      [590, 136],
      [583, 135.5],
      [577, 131],
      [580, 124.5],
      [589, 121],
      [585, 118.5],
      [576, 120],
      [570, 126.5],
      [562, 134],
      [549, 138],
      [537, 135.5],
      [528, 128],
    ];
    c.globalAlpha = inked;
    c.fillStyle = COLORS.beard;
    c.beginPath();
    shape(c, L(beard, 3));
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = COLORS.line;
    line(
      L([
        [520, 136],
        [524, 150],
        [536, 160],
        [556, 166.5],
        [577, 167],
        [592, 161.5],
        [601, 152],
        [602, 143.5],
        [598, 138],
      ]),
      W * 0.72,
      401,
      0.5,
    );
    // eye on the star, brow, nose, mouth, ear
    const blink = Math.max(0, 1 - Math.abs(mod(t, LOOP) - 5.35) / 0.11);
    line(
      L([
        [546.5, 104],
        [551, 100.4 + blink * 3],
        [556, 99 + blink * 5],
        [560.5, 100.8 + blink * 3.6],
        [563.5, 104.6],
      ]),
      W * 0.5,
      430,
      0.3,
    );
    if (blink < 0.6) {
      const [x, y] = at([558, 101.9]);
      c.beginPath();
      c.arc(x, y, 2.6, 0, TAU);
      c.fill();
      line(
        L([
          [551.5, 106.2],
          [556, 107],
          [561, 106.2],
        ]),
        W * 0.2,
        431,
      );
    }
    line(
      L([
        [543.5, 97],
        [548.5, 92.6],
        [556, 90.2],
        [563.5, 91.4],
        [568, 94.4],
      ]),
      W * 0.62,
      432,
      0.25,
    );
    line(
      L([
        [573, 111],
        [572.6, 115],
        [576, 117.6],
        [581, 116.2],
        [584, 113.4],
      ]),
      W * 0.36,
      434,
    );
    line(
      L([
        [577.5, 128.6],
        [583, 126.6],
        [591.5, 127.4],
      ]),
      W * 0.44,
      435,
      0.25,
    );
    line(
      L([
        [521, 139],
        [514, 143.5],
        [505, 139],
        [498.5, 130],
        [500, 123.5],
        [507, 124],
        [513, 130],
      ]),
      W * 0.5,
      436,
    );
    line(
      L([
        [506, 130],
        [511, 134],
        [512, 139],
      ]),
      W * 0.3,
      437,
    );
    line(
      L([
        [523, 166],
        [533, 182],
        [552, 203],
      ]),
      W * 0.36,
      438,
      0.2,
    );
    // hair: thick and straight, swept back off the brow, its ends in the wind
    const w1 = g(0.4, 4),
      w2 = g(1.5, 5.5),
      w3 = g(2.6, 6),
      w4 = g(3.4, 5);
    const lock: Pt[] = [
      [561, 80],
      [556, 66],
      [541, 55],
      [520, 51 + w1 * 0.2],
      [498, 55 + w1 * 0.4],
      [474, 68 + w1],
      [446, 82 + w2],
      [425, 86 + w2 * 1.8],
      [439, 97 + w2 * 1.1],
      [446, 104 + w2 * 0.6],
      [428, 114 + w3 * 1.5],
      [406, 120 + w3 * 2.2],
      [427, 130 + w3 * 1.1],
      [441, 136 + w3 * 0.5],
      [430, 148 + w4 * 1.4],
      [416, 157 + w4 * 2],
      [438, 163 + w4 * 0.9],
      [457, 164 + w4 * 0.2],
      [455, 174 + w4 * 0.6],
      [449, 184 + w4],
      [472, 182],
      [492, 174],
      [503, 165],
      [505, 148],
      [496, 136],
      [497, 122],
      [507, 118],
      [517, 124],
      [521, 132],
      [525, 122],
      [529, 106],
      [538, 96],
      [546, 88],
      [553, 82],
    ];
    const outline = L(lock, 5);
    c.globalAlpha = inked;
    c.fillStyle = COLORS.hair;
    c.beginPath();
    outline.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = COLORS.line;
    line(L(lock.slice(0, 23), 5), W * 0.86, 440, 0.5);
    line(L([...lock.slice(27), [561, 80]], 5), W * 0.5, 441, 0.4);
    const strands: Pt[][] = [
      [
        [551, 72],
        [530, 62],
        [505, 65],
        [478, 78 + w1 * 0.4],
        [456, 87 + w2 * 0.6],
      ],
      [
        [545, 81],
        [524, 74],
        [500, 80],
        [476, 94],
        [452, 104 + w2 * 0.6],
      ],
      [
        [535, 91],
        [515, 89],
        [494, 97],
        [474, 111],
        [448, 121 + w3 * 0.6],
      ],
      [
        [524, 104],
        [508, 104],
        [490, 113],
        [474, 128],
        [458, 139 + w3 * 0.4],
      ],
      [
        [492, 130],
        [483, 141],
        [473, 151],
        [458, 154 + w4 * 0.5],
      ],
      [
        [494, 148],
        [488, 160],
        [478, 170],
      ],
    ];
    strands.forEach((p, i) => line(L(p, 5), W * (i % 2 ? 0.34 : 0.44), 450 + i, 0.15));
  }

  /* ---------- the ground ---------- */
  const prints = Array.from({ length: 17 }, (_, i) => {
    const x = -250 - i * 128 - i * i * 1.2;
    return {
      x,
      y: yOn(RIDGE, x) + (i % 2 ? 26 : 58) + i * 0.6,
      a: 1 - i / 18,
      tilt: Math.atan((yOn(RIDGE, x + 40) - yOn(RIDGE, x - 40)) / 80),
    };
  });
  // ripples on the lit face: long wavy lines that follow the slope, broken here and there
  const ripples: { y: number; x: number; len: number; a: number; w: number }[] = [];
  for (let row = 0; row < 17; row++) {
    let x = -100 + 60 * hash(row);
    for (let j = 0; x < 6500 && j < 16; j++) {
      const len = 190 + 330 * (hash(row * 31 + j) * 0.5 + 0.5) + row * 14;
      ripples.push({
        y: 66 + row * 40 + row * row * 3.6,
        x: x + len / 2,
        len,
        a: (1 - row / 18) * (0.65 + 0.35 * hash(row * 7 + j * 3)),
        w: 0.32 + 0.16 * (hash(row + j * 5) * 0.5 + 0.5),
      });
      x += len + 60 + 190 * (hash(row * 13 + j * 7) * 0.5 + 0.5);
    }
  }
  const edgeX = (y: number) => {
    let b = EDGE[0];
    for (const p of EDGE) if (Math.abs(p[1] - y) < Math.abs(b[1] - y)) b = p;
    return b[0];
  };

  function ground(c: Pad, seed: number, v: View, intro: number) {
    const s = v.s,
      W = Math.max(8.2, 2.1 / s),
      amp = Math.min(3, 0.5 / s),
      x0 = -v.x / s - 60,
      x1 = (v.w - v.x) / s + 60,
      low = (v.h - v.y) / s + 80;
    const cut = (l: Pt[]) => {
      const i = Math.max(0, l.findIndex((p) => p[0] > x0) - 1),
        j = l.findIndex((p) => p[0] > x1);
      return l.slice(i, j < 0 ? l.length : j + 1);
    };
    const layer = (l: Pt[], fill: string, w: number, o: number, id: number, alpha: number) => {
      const p = cut(l),
        k = intro >= 1 ? 1 : smooth((intro - o) / 0.3);
      if (k <= 0) return;
      c.fillStyle = fill;
      c.globalAlpha = k;
      c.beginPath();
      p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.lineTo(p[p.length - 1][0], low);
      c.lineTo(p[0][0], low);
      c.fill();
      c.globalAlpha = alpha;
      c.fillStyle = COLORS.line;
      pen(c, p, w, id, seed, amp, k, 0, 0.6);
      c.globalAlpha = 1;
    };
    layer(FAR1, "#0d0d12", W * 0.42, 0.1, 501, 0.26);
    layer(FAR2, "#0d0d12", W * 0.5, 0.05, 502, 0.42);
    layer(RIDGE, COLORS.page, W * 1.05, 0, 503, 1);
    const k = intro >= 1 ? 1 : smooth((intro - 0.3) / 0.35);
    if (k <= 0) return;
    {
      const g = c.createLinearGradient(0, 0, 0, Math.min(low - 60, 900));
      g.addColorStop(0, "rgba(156,101,64,0.26)");
      g.addColorStop(0.35, "rgba(117,70,42,0.13)");
      g.addColorStop(1, "rgba(117,70,42,0)");
      c.fillStyle = g;
      c.globalAlpha = k;
      c.beginPath();
      EDGE.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      const r = RIDGE.filter((q) => q[0] > 205);
      c.lineTo(r[r.length - 1][0], 1500);
      [...r].reverse().forEach((q) => c.lineTo(q[0], q[1]));
      c.fill();
      c.globalAlpha = 1;
    }
    c.fillStyle = COLORS.line;
    c.globalAlpha = 0.9;
    pen(
      c,
      EDGE.filter((p) => p[1] < low),
      W * 0.8,
      504,
      seed,
      amp,
      k,
      0,
      0.3,
    );
    c.globalAlpha = 1;
    ripples.forEach((r, i) => {
      if (r.y > low || r.x - r.len / 2 > x1) return;
      const p: Pt[] = [];
      const ex = Math.max(edgeX(r.y + 14) + 46, 0);
      for (let j = 0; j <= 9; j++) {
        const x = r.x + (j / 9 - 0.5) * r.len;
        if (x < ex) continue;
        const y =
          yOn(RIDGE, x) * 0.96 +
          r.y +
          Math.sin(x * 0.0105 + r.y * 0.012) * 11 +
          Math.sin(x * 0.023 + r.y) * 4;
        p.push([x, y]);
      }
      if (p.length < 4) return;
      c.globalAlpha = clamp(r.a) * 0.62 * k;
      pen(c, through(p, 4), W * r.w, 520 + i, seed, amp * 0.8, k, 0, 0.15);
    });
    prints.forEach((q, i) => {
      if (q.x < x0) return;
      c.globalAlpha = q.a * 0.85 * k;
      const p: Pt[] = [];
      for (let j = 0; j <= 8; j++) {
        const a = (0.02 + 0.96 * (j / 8)) * Math.PI,
          [u, w] = rot(Math.cos(a) * 34, Math.sin(a) * 11, q.tilt);
        p.push([q.x + u, q.y + w]);
      }
      pen(c, through(p, 3), W * 0.5, 900 + i, seed, amp * 0.4, k, 0, 0.2);
    });
    c.globalAlpha = 1;
  }

  /* ---------- sand on the wind: it leaves the crest and runs back past him ---------- */
  const GRAINS = Array.from({ length: 230 }, (_, i) => ({
    n: 2 + (i % 3),
    ph: hash(i) * 0.5 + 0.5,
    x: hash(i + 200) * (i % 3 ? 900 : 3600) + (i % 3 ? 60 : 0),
    up: 14 + 120 * Math.pow(hash(i + 77) * 0.5 + 0.5, 2.2),
    run: 420 + 420 * (hash(i + 31) * 0.5 + 0.5),
    size: hash(i + 13) * 0.5 + 0.5,
  }));
  function sand(c: Ctx, t: number, v: View, k: number, front: boolean) {
    const px = 1 / v.s;
    c.fillStyle = COLORS.line;
    c.strokeStyle = COLORS.line;
    c.lineCap = "round";
    GRAINS.forEach((g, i) => {
      if ((i % 4 === 0) !== front) return;
      const u = mod((t / LOOP) * g.n + g.ph, 1),
        e = u * (1.3 - 0.3 * u),
        x = g.x - g.run * e,
        lift = g.up * Math.sin(Math.min(1, u * 1.15) * Math.PI) + 5 + g.up * 0.35 * u;
      const y =
          yOn(RIDGE, x) - lift * (front ? 0.22 : 1) + (front ? 34 : 0) + 7 * Math.sin(u * 9 + i),
        a = Math.sin(u * Math.PI) * (0.35 + 0.6 * g.size) * k;
      if (a < 0.03) return;
      const len = (8 + 46 * g.size * g.size) * Math.max(1, px * 0.32);
      c.globalAlpha = a;
      c.lineWidth = Math.max(0.75 * px, 1.8 + 2.0 * g.size);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len, y + len * 0.1);
      c.stroke();
    });
    c.globalAlpha = 1;
  }

  /* ---------- the star ---------- */
  function star(c: Ctx, t: number, v: View, seed: number, k: number) {
    if (k <= 0) return;
    const [x, y] = v.star,
      R = v.tall * 0.265 * (0.2 + 0.8 * k),
      beat = 1 + 0.07 * Math.sin((TAU * 2 * t) / LOOP) + 0.035 * Math.sin((TAU * 5 * t) / LOOP + 1),
      flash = Math.max(0, 1 - Math.abs(k - 0.72) * 4);
    const g = c.createRadialGradient(x, y, 0, x, y, R * 2.6 * beat);
    g.addColorStop(0, "rgba(200,216,255,0.42)");
    g.addColorStop(0.16, "rgba(150,182,255,0.17)");
    g.addColorStop(0.5, "rgba(110,150,255,0.05)");
    g.addColorStop(1, "rgba(110,150,255,0)");
    c.globalAlpha = k;
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, R * 2.6 * beat, 0, TAU);
    c.fill();
    const spike = (ang: number, len: number, wide: number, fill: string) => {
      const [dx, dy] = [Math.cos(ang), Math.sin(ang)],
        p: Pt[] = [];
      const wob = noise(seed * 3.1 + ang * 5, 3) * 0.02;
      for (const q of [-1, 1])
        for (let i = 0; i <= 10; i++) {
          const u = i / 10,
            d = q < 0 ? u : 1 - u,
            w = wide * Math.pow(1 - d, 2.6);
          p.push([
            x + dx * len * d - dy * w * q * -1 + dy * wob * len * d,
            y + dy * len * d + dx * w * q * -1 - dx * wob * len * d,
          ]);
        }
      c.fillStyle = fill;
      c.beginPath();
      p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.fill();
    };
    const up = R * 1.28 * beat * (1 + flash * 0.5),
      side = R * 0.86 * (2 - beat) * (1 + flash * 0.5),
      wd = R * 0.095;
    for (const a of [45, 135, 225, 315])
      spike(a * RAD, R * 0.34 * (2 - beat), wd * 0.62, COLORS.glow);
    spike(-90 * RAD, up, wd, COLORS.star);
    spike(90 * RAD, up * 1.12, wd, COLORS.star);
    spike(0, side, wd, COLORS.star);
    spike(180 * RAD, side, wd, COLORS.star);
    c.beginPath();
    c.arc(x, y, R * 0.105 * beat, 0, TAU);
    c.fill();
    // short hand-drawn strokes around it, as if the light were being drawn
    c.strokeStyle = COLORS.star;
    c.lineCap = "round";
    c.lineWidth = Math.max(1, R * 0.02);
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 + 22.5) * RAD,
        r0 = R * (0.62 + 0.05 * Math.sin((TAU * 2 * t) / LOOP + i * 0.8)),
        r1 = r0 + R * (i % 2 ? 0.09 : 0.13);
      c.globalAlpha = 0.6 * k;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /* ---------- the page's field of small marks, ringing out from the star ---------- */
  function field(c: Ctx, t: number, v: View, k: number) {
    const step = 30,
      [sx, sy] = v.star,
      far = Math.hypot(Math.max(sx, v.w - sx), v.h),
      ring = (mod(t, LOOP / 2) / (LOOP / 2)) * far * 1.25;
    // A thousand marks in forty shades at most: one stroke for each shade, not one for each mark.
    const shades: (Path2D | undefined)[] = [];
    for (let j = 0; j * step < v.h; j++)
      for (let i = 0; i * step < v.w; i++) {
        const n = j * 211 + i,
          z = hash(n * 1.7) * 0.5 + 0.5,
          x = (i + 0.5 + hash(n) * 0.42) * step,
          y = (j + 0.5 + hash(n + 0.5) * 0.42) * step,
          dx = x - sx,
          dy = y - sy,
          d = Math.hypot(dx, dy) || 1;
        if (d < 46) continue;
        const q = d - ring,
          l =
            (q < 0 ? Math.exp(-Math.pow(q / 90, 2)) : Math.exp(-Math.pow(q / 14, 2))) *
            clamp(1.15 - d / (far * 0.9)),
          len = 1.7 + (4.5 + z * 3) * l,
          px = x + (dx / d) * l * 5,
          py = y + (dy / d) * l * 5;
        const alpha = (0.13 + z * 0.14 + (0.42 + z * 0.2) * l) * clamp(1.05 - (y / v.h) * 0.35),
          shade = Math.round(clamp(alpha) * 40);
        const marks = (shades[shade] ??= new Path2D());
        marks.moveTo(px - ((dx / d) * len) / 2, py - ((dy / d) * len) / 2);
        marks.lineTo(px + ((dx / d) * len) / 2, py + ((dy / d) * len) / 2);
      }
    c.strokeStyle = "#fff";
    c.lineCap = "butt";
    c.lineWidth = 1.6;
    shades.forEach((marks, shade) => {
      if (!marks) return;
      c.globalAlpha = (k * shade) / 40;
      c.stroke(marks);
    });
    c.globalAlpha = 1;
  }

  // The ground changes with the pen's wobble (about nine times a second) and he changes 24 times a
  // second, so each is kept as a picture until its next change; the star, sand and field move freely.
  type Kept = { cv: HTMLCanvasElement; key: string };
  const store = new WeakMap<object, Record<string, Kept>>();
  function keep(
    c: Ctx,
    name: string,
    key: string,
    v: View,
    box: [number, number, number, number],
    paint: (k: Ctx) => void,
  ) {
    const all = store.get(c.canvas) ?? {};
    store.set(c.canvas, all);
    const m = c.getTransform(),
      k = m.a,
      [x, y, w, h] = box.map((q) => Math.round(q * k)),
      id = key + "|" + [x, y, w, h, k, v.s, v.x, v.y];
    let e = all[name];
    if (!e) e = all[name] = { cv: canvas(), key: "" };
    if (e.key !== id) {
      if (e.cv.width !== w || e.cv.height !== h) {
        e.cv.width = w;
        e.cv.height = h;
      }
      const g = e.cv.getContext("2d") as Ctx;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(k, 0, 0, k, -x, -y);
      g.save();
      paint(g);
      g.restore();
      e.key = id;
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(e.cv, x + Math.round(m.e), y + Math.round(m.f));
    c.restore();
  }

  // Every line of the loop is worked out once: his 192 pictures and the ground's six.
  let known = "";
  const pages = new Map<string, Stroke[]>();
  function play(c: Ctx, v: View, key: string | null, paint: (pad: Pad) => void) {
    const size = `${v.w} ${v.h} ${v.s}`;
    if (known !== size) pages.clear();
    known = size;
    let strokes = key === null ? undefined : pages.get(key);
    if (!strokes) {
      const pad = new Pages(c);
      paint(pad);
      strokes = pad.strokes;
      if (key !== null) pages.set(key, strokes);
    }
    for (const { path, fill, alpha, rule } of strokes) {
      c.fillStyle = fill;
      c.globalAlpha = alpha;
      c.fill(path, rule);
    }
    c.globalAlpha = 1;
  }

  /** One picture, `clock` seconds after the start: it draws itself in, then the loop runs. */
  return function draw(c: Ctx, clock: number, v: View) {
    const intro = clamp(clock / INTRO),
      t = Math.max(0, clock - INTRO),
      seed = Math.floor(clock * 8.7) % 6,
      own = (k: Ctx) => {
        k.translate(v.x, v.y);
        k.scale(v.s, v.s);
      };
    const lit = intro >= 1 ? 1 : smooth((intro - 0.68) / 0.32),
      dots = intro >= 1 ? 1 : smooth(intro / 0.4),
      // While they draw themselves in, 24 steps a second; each is done before the star is.
      step = Math.floor(clock * FPS) / FPS / INTRO,
      ground0 = intro < 0.7 ? step : 1,
      man0 = intro < 0.94 ? step : 1;
    c.fillStyle = COLORS.page;
    c.fillRect(0, 0, v.w, v.h);
    field(c, t, v, dots);
    star(c, t, v, seed, lit);
    const sky = Math.max(0, Math.floor(v.y - 420 * v.s));
    keep(c, "ground", `${seed}:${ground0}`, v, [0, sky, v.w, v.h - sky], (k) => {
      own(k);
      play(k, v, ground0 < 1 ? null : `ground ${seed}`, (pad) => ground(pad, seed, v, ground0));
      {
        // the ground sinks into the page's black before the words begin
        const y = (v.words - v.y) / v.s,
          g = k.createLinearGradient(0, y - 210, 0, y + 20);
        g.addColorStop(0, "rgba(12,12,16,0)");
        g.addColorStop(1, COLORS.page);
        k.fillStyle = g;
        k.fillRect(-v.x / v.s, y - 210, v.w / v.s, (v.h - v.words) / v.s + 220);
      }
    });
    c.save();
    own(c);
    sand(c, t, v, lit, false);
    c.restore();
    const pic = Math.floor(mod(t, LOOP) * FPS + 1e-6),
      wobble = intro < 1 ? seed % 3 : Math.floor(pic / 3) % 3;
    keep(
      c,
      "man",
      `${pic}:${wobble}:${man0}`,
      v,
      [
        Math.floor(v.x - 600 * v.s),
        Math.floor(v.y - 1030 * v.s),
        Math.ceil(860 * v.s),
        Math.ceil(1100 * v.s),
      ],
      (k) => {
        own(k);
        k.translate(-FOOT[0], -FOOT[1]);
        play(k, v, man0 < 1 ? null : `man ${pic}`, (pad) => man(pad, pic / FPS, wobble, man0, v.s));
      },
    );
    c.save();
    own(c);
    sand(c, t, v, lit, true);
    c.restore();
  };
}
