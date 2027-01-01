/**
 * The sound wave beside Cartesia's logo is a real one: Uzywa saying «هاد معناها، وهيك بتنلفظ.»
 * (public/sounds/uzyra/meaning-1.mp3), recorded once with her call voice, Cartesia's Sonic (see
 * voice-agent/uzyra_voice_lines.py). She pauses for half a second in the middle of the sentence, and
 * the logo stands in that pause. Each number is the loudness of a 56th of one half, 0 to 100.
 * A new recording needs new numbers and new times.
 */
export const LINE = {
  src: "/sounds/uzyra/meaning-1.mp3",
  /** When each half is heard, in seconds of the recording. */
  before: { from: 0.17, to: 1.32 },
  after: { from: 1.77, to: 2.81 },
  /** The voice is over here; the rest of the file is silence. */
  end: 2.9,
} as const;

export const BEFORE = [
  7, 11, 19, 24, 35, 48, 57, 68, 71, 62, 62, 67, 80, 90, 73, 48, 24, 25, 26, 23, 30, 29, 28, 33, 35,
  40, 39, 34, 27, 26, 31, 34, 30, 30, 30, 40, 44, 40, 38, 37, 40, 36, 30, 22, 18, 16, 15, 17, 18,
  20, 25, 30, 21, 11, 10, 5,
];
export const AFTER = [
  3, 33, 38, 27, 26, 28, 30, 36, 43, 61, 78, 92, 100, 86, 65, 57, 30, 5, 3, 13, 12, 48, 28, 5, 3, 3,
  3, 11, 19, 15, 23, 35, 29, 22, 26, 26, 28, 29, 26, 28, 49, 47, 22, 7, 6, 6, 7, 6, 24, 44, 44, 44,
  43, 23, 8, 3,
];

export type Half = "before" | "after";

/** The moment of the recording a bar stands for. */
export function barTime(half: Half, index: number) {
  const { from, to } = LINE[half];
  return from + ((to - from) * (index + 0.5)) / (half === "before" ? BEFORE : AFTER).length;
}

/** How long a bar takes to stand up once the voice reaches it. */
const RISE = 0.34;
/** Up, a little past its height, and back (back-out). */
function rise(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = t - 1;
  return 1 + 2.4 * u ** 3 + 1.4 * u ** 2;
}

/**
 * One half of the wave as an SVG path, a line per bar, in a box 56 wide and 100 tall. `grown`: bars
 * stand up as the voice reaches them (a dot before that). `spoken`: only the bars already heard.
 */
export function wavePath(half: Half, now = Infinity, kind: "grown" | "spoken" = "grown") {
  const bars = half === "before" ? BEFORE : AFTER;
  let d = "";
  for (let i = 0; i < bars.length; i++) {
    const since = now - barTime(half, i);
    if (kind === "spoken" && since < 0) break;
    const size = kind === "spoken" ? 1 : rise(since / RISE);
    const reach = Math.max(0.5, (bars[i] / 100) * 46 * size);
    d += `M${i + 0.5} ${(50 - reach).toFixed(2)}V${(50 + reach).toFixed(2)}`;
  }
  return d;
}
