// Emith from the waist up, for the two films on the pricing page: she stands behind the card under
// her, so her jacket runs on below the picture's edge and nothing is seen to end.
import { trace, through, type Pt, type Sheet } from "./pen.ts";

/** Where a point of the jacket lands: x from the middle of her neck, y from her chin. */
export type Place = (p: Pt) => Pt;

const side = (s: number): Pt[] => [
  [s * 19, 8],
  [s * 34, 21],
  [s * 60, 30],
  [s * 84, 46],
  [s * 92, 78],
  [s * 84, 130],
  [s * 82, 190],
  [s * 86, 330],
];

/** Neck, collar and jacket, filled white. Arms and head are drawn over it. */
export function bust(S: Sheet, B: Place, o = 0.4) {
  const w = 4.8;
  const L = (d: string, width = w, at = o) => S.line(trace(d).map(B), width, at);
  S.mask(
    [
      B([-18, -22]),
      ...through(side(-1), 5).map(B),
      ...through(side(1), 5).reverse().map(B),
      B([17, -22]),
    ],
    o,
  );
  L("M-18 -16 C-18 -4 -19 2 -20 12");
  L("M16 -16 C16 -6 17 2 18 12");
  L("M-20 12 L-1 36 L18 12", 3.6);
  L("M-34 22 C-26 52 -14 84 -5 114 C-3 140 -3 160 -3 330");
  L("M34 22 C26 52 14 84 5 114 C3 140 3 160 3 330");
  L("M-34 22 C-40 30 -43 38 -44 44 L-27 50", 3.6);
  L("M34 22 C40 30 43 38 44 44 L27 50", 3.6);
  for (const s of [-1, 1]) S.line(through(side(s).slice(4), 6).map(B), w, o);
}
