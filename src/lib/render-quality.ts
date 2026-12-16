/**
 * Render quality for the site's animated canvases (the home hero's field, Emith's dashes, the
 * intro film, the page heroes' dot fields).
 *
 * The owner's rule is that Uzywa always moves, so a slow phone never gets a still page. Instead,
 * the canvases draw fewer pixels:
 * - Phones draw at a pixel ratio of at most 1.5 (tablets and computers 2). On soft dots and dashes
 *   the difference cannot be seen, and a 3x phone draws a quarter of the pixels it would at full
 *   resolution.
 * - A frame pacer watches the frame times. When frames keep being dropped, it steps the resolution
 *   down (100% → 80% → 65%), the way games scale their resolution, and steps it back up once the
 *   device keeps up again. A refresh rate the device caps itself (iOS Low Power Mode holds
 *   animations at 30 fps) is not taken for slowness: frames count as dropped only against the
 *   fastest frame interval the device has shown.
 */

/** What the pixel ratio depends on (read from the window; plain values in tests). */
export type ScreenInfo = {
  /** window.devicePixelRatio */
  dpr: number;
  /** A touch screen without a fine pointer (phones and tablets). */
  coarse: boolean;
  /** The shorter side of the screen in CSS pixels. */
  shortSide: number;
};

/** Phones (a coarse pointer and a short side under this) draw at most at PHONE_MAX_RATIO. */
export const PHONE_SHORT_SIDE = 600;
export const PHONE_MAX_RATIO = 1.5;
export const MAX_RATIO = 2;

export function readScreen(): ScreenInfo {
  if (typeof window === "undefined") return { dpr: 1, coarse: false, shortSide: 1024 };
  const coarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches &&
    !window.matchMedia("(any-pointer: fine)").matches;
  const shortSide = Math.min(
    window.screen?.width || window.innerWidth,
    window.screen?.height || window.innerHeight,
  );
  return { dpr: window.devicePixelRatio || 1, coarse, shortSide };
}

/** The pixel ratio an animated canvas starts at on this screen (never under 1). */
export function basePixelRatio(screen: ScreenInfo = readScreen()): number {
  const cap = screen.coarse && screen.shortSide < PHONE_SHORT_SIDE ? PHONE_MAX_RATIO : MAX_RATIO;
  return Math.max(1, Math.min(screen.dpr || 1, cap));
}

/** The resolution steps the pacer moves between (a share of the base pixel ratio). */
export const QUALITY_STEPS = [1, 0.8, 0.65] as const;

export const PACER = {
  /** Frames looked at together (about a second and a half at 60 fps). */
  window: 90,
  /** How often the frames are judged, in frames. */
  every: 30,
  /** A frame counts as dropped when it took this many times the device's own frame interval. */
  dropped: 1.5,
  /** More dropped frames than this share: one step down. */
  slow: 0.25,
  /** Fewer than this share, for `upAfterMs`: one step up. */
  smooth: 0.04,
  upAfterMs: 6000,
  /** Gaps longer than this (a paused loop, a hidden tab) are not frames. */
  gapMs: 250,
} as const;

/**
 * The loops draw at most about 30 times a second at the pacer's last step: on a device that still
 * drops frames at the lowest resolution (a computer whose browser draws without the graphics card,
 * an old laptop on battery), a steady 30 reads smoother than a 60 that keeps missing frames. Games
 * and big animated sites do the same: lower the resolution first, then the frame rate.
 */
export const SLOW_FRAME_MS = 31;

/** One step of the pacer: a share of the base pixel ratio and the shortest gap between drawings. */
export type QualityLevel = { scale: number; frameMs: number };

/** The steps the pacer moves between, best first. */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
  ...QUALITY_STEPS.map((scale) => ({ scale, frameMs: 0 })),
  { scale: QUALITY_STEPS[QUALITY_STEPS.length - 1], frameMs: SLOW_FRAME_MS },
];

/**
 * Watches frame times and says when the canvas should change its resolution. Call `sample` with
 * each frame's duration in milliseconds; it returns true when `scale` changed. `frameMs` is the
 * shortest gap between drawings it wants (0: the usual cap, see frameDue).
 *
 * With the canvas's base pixel ratio, steps that would not change anything are skipped: on a
 * computer screen at 100% (ratio 1) the resolution cannot go lower, so a slow one used to step
 * 100% → 80% → 65% with no effect (each step re-sized the canvas for nothing) and stayed slow.
 * It now goes straight to the steps that help. Each time it has to come back down after stepping
 * up, it waits twice as long before trying again (up to a minute), so a device on the edge does
 * not swing between the two.
 */
export class FramePacer {
  private times: number[] = [];
  private step = 0;
  /** Time since the last judgement, and how long the frames have been judged smooth in a row. */
  private elapsed = 0;
  private smoothFor = 0;
  private count = 0;
  private wait: number = PACER.upAfterMs;
  private wentUp = false;

  /** The canvas's base pixel ratio (see basePixelRatio). */
  private readonly base: number;

  constructor(base = 2) {
    this.base = base;
  }

  /** The share of the base pixel ratio to draw at now. */
  get scale(): number {
    return QUALITY_LEVELS[this.step].scale;
  }

  /** The shortest gap between drawings, in ms (0: the usual 60 a second). */
  get frameMs(): number {
    return QUALITY_LEVELS[this.step].frameMs;
  }

  /**
   * Starts at the lowest useful step: for a canvas whose browser draws without the graphics card
   * (see softwareRendering). It still steps back up if the device keeps up.
   */
  startLow(): void {
    this.step = QUALITY_LEVELS.length - 1;
    this.times = [];
    this.smoothFor = 0;
  }

  sample(ms: number): boolean {
    if (!(ms > 0) || ms > PACER.gapMs) return false;
    this.times.push(ms);
    if (this.times.length > PACER.window) this.times.shift();
    this.elapsed += ms;
    this.count += 1;
    if (this.count % PACER.every !== 0 || this.times.length < PACER.window * 0.66) return false;
    // The device's own frame interval: a low percentile of the recent frames (8.3 ms at 120 Hz,
    // 16.7 ms at 60 Hz, 33.3 ms when the system holds animations at 30 fps).
    const sorted = [...this.times].sort((a, b) => a - b);
    // Never under a 60 Hz frame: the loops draw at most about 60 times a second (see frameDue),
    // and on 120–165 Hz or variable-rate screens the normal jitter between vsyncs used to count as
    // dropped frames, so the resolution kept stepping down and up (each step a visible hitch).
    const interval = Math.max(16, sorted[Math.floor(sorted.length * 0.1)]);
    const dropped =
      this.times.filter((t) => t > interval * PACER.dropped).length / this.times.length;
    this.smoothFor = dropped < PACER.smooth ? this.smoothFor + this.elapsed : 0;
    this.elapsed = 0;
    if (dropped > PACER.slow) {
      const next = this.next(1);
      if (next === this.step) return false;
      if (this.wentUp) this.wait = Math.min(PACER.upAfterMs * 8, this.wait * 2);
      this.wentUp = false;
      return this.change(next);
    }
    if (this.step > 0 && this.smoothFor >= this.wait) {
      this.wentUp = true;
      return this.change(this.next(-1));
    }
    return false;
  }

  /** The next step in a direction that changes the drawing (same step when there is none). */
  private next(by: 1 | -1): number {
    const ratio = (i: number) => canvasPixelRatio(this.base, QUALITY_LEVELS[i].scale);
    const same = (i: number) =>
      ratio(i) === ratio(this.step) && QUALITY_LEVELS[i].frameMs === this.frameMs;
    let i = this.step + by;
    while (i >= 0 && i < QUALITY_LEVELS.length && same(i)) i += by;
    return i < 0 || i >= QUALITY_LEVELS.length ? this.step : i;
  }

  private change(to: number): boolean {
    const before = canvasPixelRatio(this.base, this.scale);
    this.step = to;
    this.times = [];
    this.smoothFor = 0;
    return canvasPixelRatio(this.base, this.scale) !== before;
  }
}

/** The pixel ratio to draw at: the base ratio times the pacer's scale, never under 1. */
export function canvasPixelRatio(base: number, scale: number): number {
  return Math.max(1, base * scale);
}

/**
 * The animated loops draw at most about 60 times a second. Browsers on 120, 144 and 165 Hz screens
 * (most gaming PCs and many Android phones) call requestAnimationFrame at the screen's rate, so the
 * same drawing ran two to almost three times as often as on a 60 Hz iPad, for no visible gain.
 * 12.5 ms lets a 120 Hz screen draw every second frame (60 fps) and a 144 Hz one every second (72).
 */
export const MIN_FRAME_MS = 12.5;

/** True when enough time has passed since the last drawn frame (or nothing was drawn yet). */
export function frameDue(now: number, lastDrawn: number, minMs = 0): boolean {
  return !lastDrawn || now - lastDrawn >= Math.max(MIN_FRAME_MS, minMs);
}

/**
 * Large canvases draw at most this many device pixels (about a 2560 x 1440 screen). A full-width
 * canvas on a 4K monitor at 200% was over 8 million pixels to clear and fill every frame; soft
 * dots look the same at a slightly lower resolution.
 */
export const PIXEL_BUDGET = 4_000_000;

/** The pixel ratio that keeps a width x height canvas inside the pixel budget (never under 1). */
export function budgetPixelRatio(ratio: number, width: number, height: number): number {
  const area = Math.max(1, width * height);
  return Math.max(1, Math.min(ratio, Math.sqrt(PIXEL_BUDGET / area)));
}

/**
 * True when the browser draws WebGL without the graphics card (hardware acceleration off, a
 * blocked graphics driver, a remote desktop or virtual machine). Every frame of an animated canvas
 * then costs the processor what the graphics card would do for free, so the canvases start at
 * their lightest step. Read once per page.
 */
let software: boolean | undefined;
export function softwareRendering(): boolean {
  if (software !== undefined) return software;
  software = false;
  if (typeof document === "undefined") return software;
  try {
    const probe = document.createElement("canvas");
    const strict = probe.getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!strict) {
      // No WebGL at all is not the same as slow WebGL: only a context that exists without the
      // caveat flag but not with it tells us the drawing is done in software.
      const any = document.createElement("canvas").getContext("webgl");
      software = !!any;
      any?.getExtension("WEBGL_lose_context")?.loseContext();
      return software;
    }
    const info = strict.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(strict.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
    strict.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    software = false;
  }
  return software;
}
