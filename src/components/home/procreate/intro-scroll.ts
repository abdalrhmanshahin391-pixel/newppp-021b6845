/**
 * The home introduction's card: how it grows with the scroll and how the pointer's pill follows.
 * Pure, so it is tested without a browser.
 */

/** The card scales up from `from` to 1 while its top travels from the viewport's bottom to `end`. */
export const SCROLL = {
  desktop: { from: 0.5, end: 0.5 },
  /** Phones: a light scale, finished higher on the screen. */
  mobile: { from: 0.92, end: 0.8 },
  mobileMax: 768,
  /** Seconds the card takes to catch up with the scroll. */
  catchUp: 1,
} as const;

export const power2Out = (p: number) => 1 - (1 - p) * (1 - p);
export const power3Out = (p: number) => 1 - (1 - p) ** 3;
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** How far the scroll has carried the card (0 below the fold, 1 once its top reaches `end`). */
export function scrollProgress(top: number, viewport: number, mobile: boolean) {
  const { end } = mobile ? SCROLL.mobile : SCROLL.desktop;
  const travel = viewport - viewport * end;
  return travel <= 0 ? 1 : clamp01((viewport - top) / travel);
}

/** The card's scale for a (smoothed) progress. */
export function cardScale(progress: number, mobile: boolean) {
  const { from } = mobile ? SCROLL.mobile : SCROLL.desktop;
  return mix(from, 1, power2Out(clamp01(progress)));
}

/**
 * A value that glides to its target over a fixed time and, when the target moves mid-way, starts
 * again from where it is (so it never jumps). Used for the scroll catch-up and the cursor pill.
 */
export class Glide {
  value: number;
  private from: number;
  private to: number;
  private elapsed: number;
  private readonly duration: number;
  private readonly ease: (p: number) => number;

  constructor(value: number, duration: number, ease: (p: number) => number) {
    this.value = value;
    this.from = value;
    this.to = value;
    this.elapsed = duration;
    this.duration = duration;
    this.ease = ease;
  }

  get target() {
    return this.to;
  }

  get settled() {
    return this.elapsed >= this.duration;
  }

  set(target: number) {
    if (target === this.to) return;
    this.from = this.value;
    this.to = target;
    this.elapsed = 0;
  }

  jump(value: number) {
    this.value = this.from = this.to = value;
    this.elapsed = this.duration;
  }

  step(dt: number) {
    if (this.settled) return this.value;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    this.value = mix(this.from, this.to, this.ease(this.elapsed / this.duration));
    return this.value;
  }
}
