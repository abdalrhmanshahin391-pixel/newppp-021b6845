// Sleeves, cuffs and fingers for Emith's films on the empty board.
import { RAD, clamp, dist, lerp, mix, smooth, through, type Pt } from "./pen.ts";

/* ---------- a sleeve: shoulder, elbow, wrist, one skin round the bend ---------- */
/* lead = the points that carry the outer line in from the neck, so the arm grows out of the shoulder */
/* upper: whether the line on the inside of the bend is the one that runs up to the neck; a side (-1, 1) lets the bend decide */
export function sleeve(
  P: Pt,
  E: Pt,
  W: Pt,
  rp: number,
  re: number,
  rw: number,
  lead: Pt[] = [],
  on: boolean | number = false,
) {
  const u = (a: Pt, b: Pt): Pt => {
    const l = dist(a, b) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const d1 = u(P, E),
    d2 = u(E, W),
    side = d1[0] * d2[1] - d1[1] * d2[0] >= 0 ? 1 : -1; // which way it bends
  const upper = typeof on === "number" ? side !== on : on; // which line runs up to the neck: the one on top of the arm
  const nr = (d: Pt): Pt => [d[1] * side, -d[0] * side],
    n1 = nr(d1),
    n2 = nr(d2); // outward normals
  const off = (p: Pt, n: Pt, r: number): Pt => [p[0] + n[0] * r, p[1] + n[1] * r];
  const nm = u([0, 0], [n1[0] + n2[0] + 1e-6, n1[1] + n2[1]]),
    bend = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1));
  // the outside of the elbow: a real curve, tighter the more it bends
  const w = clamp((bend - 0.5) / 0.9),
    rn = lerp(re * 0.97, re * 1.1, w),
    q1 = off(mix(P, E, 0.8), n1, re),
    q2 = off(mix(E, W, 0.22), n2, re * 0.99);
  const joint =
    w > 0.05
      ? [
          mix(q1, off(E, u([0, 0], [n1[0] * 2 + n2[0], n1[1] * 2 + n2[1]]), re * 1.05), w),
          off(E, nm, rn),
          mix(q2, off(E, u([0, 0], [n1[0] + n2[0] * 2, n1[1] + n2[1] * 2]), re * 1.05), w),
        ]
      : [off(E, nm, rn)];
  const from = upper ? [off(P, n1, rp * 0.9)] : lead;
  const outer = through(
    [
      ...from,
      off(mix(P, E, 0.36), n1, lerp(rp, re, 0.4)),
      off(mix(P, E, 0.66), n1, re * 1.02),
      ...joint,
      off(mix(E, W, 0.42), n2, lerp(re, rw, 0.28)),
      off(mix(E, W, 0.72), n2, lerp(re, rw, 0.66)),
      off(W, n2, rw),
    ],
    7,
  );
  // the inner line: two runs that meet in the crook
  const a = off(P, n1, -rp * 0.8),
    b = off(E, n1, -re),
    c = off(E, n2, -re),
    d = off(W, n2, -rw);
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  let X = mix(b, c, 0.5);
  if (Math.abs(den) > 1e-3) {
    const s = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den,
      q = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    if (s > 0.05 && s < 1.6 && q > -0.6 && q < 0.9)
      X = mix(X, [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], smooth((bend - 0.12) / 0.4));
  }
  const sharp = smooth((bend - 0.7) / 0.5),
    k = off(X, nm, 3.2 * (1 - sharp)); // a soft crook until it really folds
  const start = upper
    ? [...lead, off(mix(P, X, 0.42), n1, -2.5)]
    : [a, off(mix(a, X, 0.5), n1, -1)];
  const mid = off(mix(X, d, 0.45), n2, -1.8);
  let inUp: Pt[], inFore: Pt[];
  if (sharp > 0.5) {
    inUp = through([...start, X], 7);
    inFore = through([X, mid, d], 7);
  } else {
    const all = through([...start, k, mid, d], 7),
      cutAt = all.length - 14;
    inUp = all.slice(0, cutAt);
    inFore = all.slice(cutAt - 1);
  }
  const inner = [...inUp, ...inFore.slice(1)];
  return {
    outer,
    inner,
    inUp,
    inFore,
    X,
    bend,
    sharp,
    d2,
    n2,
    W,
    skin: [...outer, ...inner.slice().reverse()],
  };
}
/* the end of the sleeve: two bands across the wrist */
export type Sleeve = ReturnType<typeof sleeve>;
export function cuff(a: Pick<Sleeve, "W" | "d2" | "n2">, rw: number, back = 0) {
  const { W, d2, n2 } = a,
    at = (s: number, k: number): Pt => [W[0] + d2[0] * s + n2[0] * k, W[1] + d2[1] * s + n2[1] * k];
  return through(
    [at(-back, rw), at(3.5 - back, rw * 0.45), at(4 - back, -rw * 0.4), at(-back, -rw)],
    5,
  );
}

/* a finger: a bent tube with a round end. Returns its open outline (base, tip, base). */
export function finger(
  x: number,
  y: number,
  len: number,
  r: number,
  a: number,
  curl: number,
  thin = 0.84,
) {
  const seg = [0.42, 0.32, 0.26],
    J: Pt[] = [[x, y]];
  let g = a;
  seg.forEach((k, i) => {
    g += i ? curl * (1 + 0.15 * i) : 0;
    const p = J[i];
    J.push([p[0] + Math.cos(g * RAD) * len * k, p[1] + Math.sin(g * RAD) * len * k]);
  });
  const mid = through(J, 5),
    n = mid.length,
    A: Pt[] = [],
    B: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const q = mid[Math.max(0, i - 1)],
      s = mid[Math.min(n - 1, i + 1)],
      l = dist(q, s) || 1,
      dx = (s[0] - q[0]) / l,
      dy = (s[1] - q[1]) / l,
      u = i / (n - 1),
      h = r * lerp(1, thin, u) * (1 + 0.06 * Math.exp(-(((u - 0.45) / 0.12) ** 2)));
    A.push([mid[i][0] + dy * h, mid[i][1] - dx * h]);
    B.push([mid[i][0] - dy * h, mid[i][1] + dx * h]);
  }
  const e = mid[n - 1],
    q = mid[n - 2],
    b = Math.atan2(e[1] - q[1], e[0] - q[0]),
    tip: Pt[] = [];
  for (let k = 1; k < 8; k++) {
    const c = b - Math.PI / 2 + (Math.PI * k) / 8,
      h = r * thin * (1 + 0.1 * Math.sin((Math.PI * k) / 8));
    tip.push([e[0] + Math.cos(c) * h, e[1] + Math.sin(c) * h]);
  }
  return { line: [...A, ...tip, ...B.reverse()], mid, end: e, g };
}
