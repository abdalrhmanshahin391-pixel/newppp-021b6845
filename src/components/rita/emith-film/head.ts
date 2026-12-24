// Emith's head for her films on the empty board: the lines of the first drawing the owner chose.
import { RAD, bez, clamp, disc, lerp, poly, rot, soft, trace, type Pt, type Sheet } from "./pen.ts";

/* ---------- Emith's head: the lines of the first drawing, given depth so it can turn ---------- */
const HC: Pt = [192, 205];
// path, width, depth
const HAIR = (
  [
    ["M118 130 C94 122 88 86 114 72 C138 58 170 74 166 102 C164 116 156 124 148 128", 4.6, -0.75],
    ["M126 102 C126 88 146 86 148 98 C150 110 134 114 131 104", 3.4, -0.7],
    ["M146 126 C182 104 238 108 260 144 C276 170 272 208 264 244 C262 252 258 258 252 262", 4.6, 0],
    ["M120 136 C100 162 100 204 114 240 C118 250 124 256 131 258", 4.6, 0],
    ["M127 186 C146 178 176 158 200 126", 4.6, 0.4],
    ["M200 126 C206 146 224 164 254 176", 4.6, 0.4],
    ["M178 150 C180 160 184 168 191 173", 3.4, 0.5],
    ["M134 190 C128 236 150 280 192 290 C226 282 250 250 250 198", 4.6, 0.5],
  ] as [string, number, number][]
).map(([d, w, z]) => ({ p: trace(d), w, z }));
const BAND = trace("M114 133 C127 145 146 142 158 125");
const BROWS = ["M150 186 C158 182 168 182 176 185", "M206 185 C214 182 224 182 232 186"].map((d) =>
  trace(d, 3),
);
const GLASSES = (
  [
    [
      "M139 196 C155 191 172 192 186 196 C189 207 189 220 185 230 C170 233 153 233 139 230 C135 219 135 207 139 196",
      4.6,
    ],
    [
      "M196 196 C211 192 229 191 246 196 C249 207 249 220 245 230 C230 233 213 233 198 230 C194 220 194 207 196 196",
      4.6,
    ],
    ["M186 205 C190 200 193 200 196 205", 4.2],
    ["M139 203 L127 198", 3.4],
    ["M246 203 L256 198", 3.4],
  ] as [string, number][]
).map(([d, w]) => ({ p: trace(d), w }));
const NOSE = trace("M193 238 C190 244 193 248 198 245", 2);
/* the whole outside of the head, to hide what is behind it */
const HEADMASK = trace(
  "M120 136 C100 162 100 204 114 240 C118 250 124 256 131 258 L152 270 C164 282 178 288 192 290 C206 287 222 278 232 266 L252 262 C258 258 262 252 264 244 C272 208 276 170 260 144 C238 108 182 104 146 126 C138 130 128 132 120 136",
);

/* f: x, y = where the neck meets the chin, s size, roll (deg), yaw / pitch -1..1, bun [dx,dy,turn], look [x,y] -1..1,
   lid [l,r] 0..1, joy [l,r] 0..1, brow [l,r] lift, frown, mouth {open, w, lift, o, side}, blush, wide, thick */
export type Pair = [number, number];
export type Mouth = { open?: number; w?: number; lift?: number; o?: number; side?: number };
export type Pose = {
  x: number;
  y: number;
  s: number;
  roll: number;
  yaw?: number;
  pitch?: number;
  bun?: [number, number, number];
  look?: Pair;
  lid?: Pair;
  joy?: Pair;
  brow?: Pair;
  frown?: number;
  mouth?: Mouth;
  blush?: number;
  wide?: number;
  thick?: number;
  stretch?: number;
  pupil?: number;
  band?: number;
  /** Steam on her glasses, from the bottom up: 0 clear, 1 all over. */
  fog?: number;
  /** Degrees her bun sits lower round the back of her head, to leave room for a hat. */
  nape?: number;
};
/** Where a point of the head's drawing lands for a pose, at a depth (0 her ears, 1 her face). */
export function headAt(f: Pose) {
  const yaw = f.yaw || 0,
    pitch = f.pitch || 0,
    s = f.s,
    st = f.stretch || 1;
  const world = (x: number, y: number): Pt => {
    const [u, v] = rot(((x - 192) * s) / Math.sqrt(st), (y - 300) * s * st, f.roll * RAD);
    return [u + f.x, v + f.y];
  };
  return (z: number) =>
    (p: Pt): Pt => {
      const x = (p[0] - HC[0]) * (1 - 0.05 * Math.abs(yaw) * (z > 0.3 ? 1.6 : 0.4)) + yaw * 15 * z,
        y = p[1] - HC[1] + pitch * 12 * z;
      return world(HC[0] + x, HC[1] + y);
    };
}
export function head(S: Sheet, f: Pose, o = 0) {
  const id0 = S.id; // each line keeps its own wobble, whatever else is drawn
  const th = f.thick || 1,
    s = f.s,
    at = headAt(f);
  const bun = f.bun || [0, 0, 0],
    nape = (f.nape || 0) * RAD;
  const bunAt =
    (z: number) =>
    (p: Pt): Pt => {
      const [u, v] = rot(p[0] - 146, p[1] - 128, (bun[2] || 0) * RAD);
      const k = clamp((134 - p[1]) / 60);
      const q: Pt = [146 + u + bun[0] * k, 128 + v + bun[1] * k];
      if (!nape) return at(z)(q);
      const [a, b] = rot(q[0] - HC[0], q[1] - HC[1], -nape);
      return at(z)([HC[0] + a, HC[1] + b]);
    };
  // the bun sits behind the hair
  S.mask(HAIR[0].p.map(bunAt(-0.75)), o);
  S.line(HAIR[0].p.map(bunAt(-0.75)), HAIR[0].w * th, o);
  S.line(HAIR[1].p.map(bunAt(-0.7)), HAIR[1].w * th, o + 0.02);
  S.mask(HEADMASK.map(at(0.1)), o + 0.06);
  S.line(BAND.map(bunAt(-0.35)), 10.5 * s * (f.band || 1), o + 0.05, "blue", 0, 1, 0.92);
  for (let i = 2; i < HAIR.length; i++)
    S.line(HAIR[i].p.map(at(HAIR[i].z)), HAIR[i].w * th, o + 0.04 * i);
  const face = at(1),
    brow = f.brow || [0, 0],
    fr = f.frown || 0;
  BROWS.forEach((l, i) => {
    const c = i ? 219 : 163,
      sg = i ? 1 : -1;
    S.line(
      l
        .map(([x, y]): Pt => [
          x,
          y -
            brow[i] -
            (Math.abs(brow[i]) > 2 ? 1.2 * (1 - ((x - c) / 13) ** 2) : 0) -
            (x - c) * sg * fr * 0.3,
        ])
        .map(at(0.9)),
      3.5 * th,
      o + 0.34 + 0.03 * i,
    );
  });
  // eyes: under the glasses
  const look = f.look || [0, 0],
    lid = f.lid || [0, 0],
    joy = f.joy || [0, 0],
    pop = S.on(o + 0.55),
    W = f.wide || 0;
  const eyes: Pt[] = [
    [162, 213],
    [221, 213],
  ];
  eyes.forEach(([ex, ey], i) => {
    S.id = id0 + 20 + i * 6;
    if (pop < 0.02) return;
    const j = joy[i],
      L = lid[i],
      e = at(1.05);
    if (j > 0.5) {
      const k = (j - 0.5) * 2,
        h = 9 * k;
      S.line(
        trace(
          `M${ex - 9} ${ey + 4} C${ex - 6} ${ey + 4 - h * 1.35} ${ex + 6} ${ey + 4 - h * 1.35} ${ex + 9} ${ey + 4}`,
          2.5,
        ).map(e),
        4.4 * th,
        0,
      );
      return;
    }
    const r = (f.pupil || 5.9) * (1 + 0.16 * W) * pop,
      px = ex + look[0] * 11,
      py = ey + look[1] * 8,
      shut = clamp((L - 0.72) / 0.28);
    if (shut < 0.6) {
      S.add(soft(disc(px, py, r, r * (1 - 0.85 * shut)).map(e)), "ink");
      if (s > 0.7 && shut < 0.3)
        S.add(soft(disc(px + 1.9, py - 2.1, 1.75, 1.75, 0, 10).map(e)), "bg");
    }
    if (L > 0.12) {
      const y = lerp(ey - 13, ey + 5, clamp(L)) + look[1] * 3 * (1 - L),
        c = lerp(-6, 3.5, clamp(L)),
        q = trace(
          `M${ex - 11} ${y + 3} C${ex - 6} ${y + 3 + c} ${ex + 6} ${y + 3 + c} ${ex + 11} ${y + 3}`,
          2.5,
        );
      const over: Pt[] = [[ex - 11, ey - 15], ...q, [ex + 11, ey - 15]];
      S.add(poly(over.map(e)), "bg");
      S.line(q.map(e), 3.5 * th, 0);
    }
  });
  const fog = f.fog || 0;
  if (fog > 0.01)
    for (const g of [0, 1]) {
      const top = 234 - 44 * fog;
      S.add(
        poly(
          GLASSES[g].p
            .map(([x, y]): Pt => [
              x,
              Math.max(y, top + (fog < 0.98 ? 1.8 * Math.sin(x * 0.3 + fog * 9) : 0)),
            ])
            .map(face),
        ),
        "mist",
      );
    }
  S.id = id0 + 40;
  GLASSES.forEach((l, i) => S.line(l.p.map(face), l.w * th, o + 0.4 + 0.03 * i));
  S.line(NOSE.map(at(1.3)), 3.4 * th, o + 0.5);
  const blush = f.blush || 0;
  if (blush > 0.05)
    for (const c of [152, 233])
      for (const k of [-1, 0, 1])
        S.line(
          (
            [
              [c + k * 5.5 + 2, 241],
              [c + k * 5.5, 244],
              [c + k * 5.5 - 2, 247.5],
            ] as Pt[]
          ).map(at(0.85)),
          2.8 * th * clamp(blush),
          0,
          "blue",
        );
  S.id = id0 + 60;
  mouth(S, f.mouth || {}, at(1), th, o + 0.58);
  S.id = id0 + 70;
}
function mouth(S: Sheet, m: Mouth, at: (p: Pt) => Pt, th: number, o: number) {
  const cx = 193 + (m.side || 0) * 6,
    cy = 257,
    open = m.open || 0,
    w = 15 * (m.w || 1),
    lift = m.lift ?? 1;
  const r = m.o || 0;
  if (r > 0.05) {
    S.line(
      disc(cx, cy + 1, 3 + 4.6 * r, 3 + 5.6 * r, 0, 20)
        .concat([[cx + 3 + 4.6 * r, cy + 1] as Pt])
        .map(at),
      3.5 * th,
      o,
    );
    return;
  }
  const L: Pt = [cx - w, cy - 2.2 * lift - open],
    R: Pt = [cx + w, cy - 3 * lift - open + (m.side || 0) * -2.5];
  if (open < 0.12) {
    // the smile of the first drawing: a thin crescent
    const d = 6.6 * lift,
      k = 3.2 * clamp(lift),
      top: Pt[] = [],
      low: Pt[] = [];
    bez(L, [cx - w * 0.45, cy + d - k * 0.6], [cx + w * 0.45, cy + d - k * 0.6], R, top, 3);
    bez(L, [cx - w * 0.4, cy + d + k], [cx + w * 0.4, cy + d + k], R, low, 3);
    if (S.on(o) > 0.9) S.add(poly([L, ...low, ...top.reverse()].map(at)), "ink");
    S.line([L, ...low].map(at), 3.3 * th, o);
    return;
  }
  const top: Pt[] = [L],
    low: Pt[] = [],
    u = 2.5 * lift + open * 0.5,
    dn = 6 + 17 * open;
  bez(L, [cx - w * 0.4, cy + u], [cx + w * 0.4, cy + u], R, top, 3);
  bez(R, [cx + w * 0.86, cy + dn], [cx - w * 0.86, cy + dn], L, low, 3);
  const all = [...top, ...low],
    teeth = [...top];
  const t2: Pt[] = [];
  bez(
    [R[0] - 1.5, R[1] + 3],
    [cx + w * 0.5, cy + u + 5 * open + 1],
    [cx - w * 0.5, cy + u + 5 * open + 1],
    [L[0] + 1.5, L[1] + 3],
    t2,
    3,
  );
  S.add(poly(all.map(at)), "bg");
  if (open > 0.3) S.add(poly([...teeth, ...t2].map(at)), "ink");
  S.line(all.map(at), 3.5 * th, o);
}
