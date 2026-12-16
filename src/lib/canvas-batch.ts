/**
 * Draws many small marks of different strengths with a handful of canvas calls.
 *
 * The animated fields drew every dot on its own: set its opacity, fill one tiny square, next dot.
 * A field of a few thousand dots was a few thousand separate drawing steps on every frame, and on
 * a computer drawing without the graphics card that alone could take most of a frame. Here the
 * marks are sorted into a few opacity levels (16, so a step of opacity 0.06 that the eye cannot
 * tell apart on faint dots), each level is one path, and a frame ends with one fill or stroke per
 * level. This is how canvas-heavy sites keep thousands of particles smooth.
 */

/** Opacity levels a mark is rounded to. */
export const ALPHA_LEVELS = 16;

/** The level (1..levels) for an opacity, or 0 when the mark is too faint to draw. */
export function alphaLevel(alpha: number, levels = ALPHA_LEVELS): number {
  if (!(alpha >= 0.01)) return 0;
  return Math.min(levels, Math.max(1, Math.round(alpha * levels)));
}

export class AlphaBatch {
  private paths: (Path2D | undefined)[] = [];
  private readonly levels: number;

  constructor(levels = ALPHA_LEVELS) {
    this.levels = levels;
  }

  private path(alpha: number): Path2D | undefined {
    const level = alphaLevel(alpha, this.levels);
    if (!level) return undefined;
    return (this.paths[level] ??= new Path2D());
  }

  /** A filled square or rectangle. */
  rect(alpha: number, x: number, y: number, w: number, h: number): void {
    this.path(alpha)?.rect(x, y, w, h);
  }

  /** A straight line, drawn by `stroke`. */
  line(alpha: number, x0: number, y0: number, x1: number, y1: number): void {
    const p = this.path(alpha);
    if (!p) return;
    p.moveTo(x0, y0);
    p.lineTo(x1, y1);
  }

  /** Fills every level with the context's current fill style, then empties the batch. */
  fill(ctx: CanvasRenderingContext2D): void {
    this.flush(ctx, (p) => ctx.fill(p));
  }

  /** Strokes every level with the context's current stroke style, then empties the batch. */
  stroke(ctx: CanvasRenderingContext2D): void {
    this.flush(ctx, (p) => ctx.stroke(p));
  }

  private flush(ctx: CanvasRenderingContext2D, paint: (p: Path2D) => void): void {
    const before = ctx.globalAlpha;
    for (let level = 1; level <= this.levels; level += 1) {
      const p = this.paths[level];
      if (!p) continue;
      ctx.globalAlpha = level / this.levels;
      paint(p);
    }
    ctx.globalAlpha = before;
    this.paths = [];
  }
}
