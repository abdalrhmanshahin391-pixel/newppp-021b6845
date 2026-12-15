import { useEffect, type RefObject } from "react";
import { basePixelRatio, canvasPixelRatio, frameDue, FramePacer } from "@/lib/render-quality";

const BLUE = [60, 130, 246] as const; // #3C82F6, Uzywa's blue

type Dash = { r: number; a: number; k: number; spin: number };

/**
 * The field of blue dashes around Emith (the home page's Emith card, and the sign-in and sign-up
 * pages): dashes turn slowly round her, brighter on a ring around her and near the pointer, dimmed
 * behind the words. `burst` (0 to 1) throws them outwards; set it to 1 on a tap.
 *
 * Our own 2D canvas: one pass per frame, dashes batched by brightness. It runs only while the card
 * is on screen and the tab is visible; reduced motion draws one still frame.
 */
export function useDashVortex({
  card,
  canvas,
  figure,
  copy,
  burst,
}: {
  card: RefObject<HTMLElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  figure: RefObject<HTMLElement | null>;
  copy: RefObject<HTMLElement | null>;
  burst: { current: number };
}) {
  useEffect(() => {
    const cardEl = card.current;
    const canvasEl = canvas.current;
    const figureEl = figure.current;
    const ctx = canvasEl?.getContext("2d");
    if (!cardEl || !canvasEl || !figureEl || !ctx) return;

    let width = 0;
    let height = 0;
    // Fewer pixels on phones, and fewer still while frames are being dropped (see render-quality).
    const base = basePixelRatio();
    const pacer = new FramePacer();
    let dpr = 1;
    let centre = { x: 0, y: 0, ring: 200 };
    // The words' box: dashes behind it are dimmed so the text stays easy to read.
    let quiet = { x0: 0, y0: 0, x1: 0, y1: 0 };
    let dashes: Dash[] = [];
    let seeded = "";
    const pointer = { x: -9999, y: -9999, on: 0 };

    const seed = (n: number) => {
      let s = 1234567;
      const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      const reach = Math.hypot(width, height);
      return Array.from({ length: n }, () => {
        const near = rand() < 0.42;
        // Gaussian-ish spread around the ring, the rest thinly out to the corners.
        const g = (rand() + rand() + rand() - 1.5) * 0.55;
        const r = near ? centre.ring * (1 + g * 0.5) : centre.ring * 0.55 + rand() * reach;
        return { r: Math.max(12, r), a: rand() * Math.PI * 2, k: rand(), spin: 0 };
      });
    };

    const measure = () => {
      const rect = cardEl.getBoundingClientRect();
      const fig = figureEl.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = canvasPixelRatio(base, pacer.scale);
      canvasEl.width = Math.round(width * dpr);
      canvasEl.height = Math.round(height * dpr);
      centre = {
        x: fig.left - rect.left + fig.width / 2,
        y: fig.top - rect.top + fig.height * 0.48,
        ring: Math.max(120, fig.height * 0.5),
      };
      const words = copy.current?.getBoundingClientRect();
      quiet = words
        ? {
            x0: words.left - rect.left - 32,
            y0: words.top - rect.top - 32,
            x1: words.right - rect.left + 32,
            y1: words.bottom - rect.top + 32,
          }
        : { x0: 0, y0: 0, x1: 0, y1: 0 };
      // New dashes only when the field's size or ring changes, so a card that grows (an error
      // note, a new step) moves the dimmed box without starting the field over.
      const key = `${Math.round(width)}x${Math.round(height)}:${Math.round(centre.ring / 8)}`;
      if (key !== seeded) {
        seeded = key;
        const count = Math.min(width < 700 ? 420 : 900, Math.round((width * height) / 1500));
        dashes = seed(count);
      }
    };

    const BUCKETS = 6;
    const paths: Path2D[] = [];
    let t = 0;
    const draw = (dt: number) => {
      t += dt;
      burst.current = Math.max(0, burst.current - dt * 1.4);
      pointer.on += ((pointer.x > -999 ? 1 : 0) - pointer.on) * Math.min(1, dt * 6);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (let b = 0; b < BUCKETS; b++) paths[b] = new Path2D();
      const kick = burst.current * burst.current;
      for (const d of dashes) {
        // Slower further out, so the field shears like a slow vortex.
        const speed = 0.05 + 0.22 * (centre.ring / (d.r + centre.ring)) + d.k * 0.03;
        d.a += speed * dt;
        const rr = d.r + kick * (60 + 140 * d.k) * Math.min(1, centre.ring / d.r + 0.4);
        const ca = Math.cos(d.a);
        const sa = Math.sin(d.a);
        let x = centre.x + rr * ca * 1.18;
        let y = centre.y + rr * sa * 0.86 + Math.sin(t * 0.7 + d.k * 9) * 2;
        const ring = Math.exp(-(((d.r - centre.ring) / (centre.ring * 0.32)) ** 2));
        let light = ring * (0.75 + 0.25 * Math.sin(t * 1.3 + d.k * 20)) + kick * 0.8;
        if (pointer.on > 0.01) {
          const px = x - pointer.x;
          const py = y - pointer.y;
          const dist = Math.hypot(px, py);
          if (dist < 200) {
            const f = (1 - dist / 200) * pointer.on;
            light += f * 0.9;
            x += (px / (dist || 1)) * f * 18;
            y += (py / (dist || 1)) * f * 18;
          }
        }
        light = Math.min(1, light);
        if (x > quiet.x0 && x < quiet.x1 && y > quiet.y0 && y < quiet.y1) {
          if (d.k < 0.7) continue;
          light *= 0.25;
        }
        const len = 1.6 + light * (7 + d.k * 5);
        // Along the turn: the tangent of the ellipse.
        let tx = -sa * 1.18;
        let ty = ca * 0.86;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        const bucket = Math.min(BUCKETS - 1, Math.floor((0.12 + 0.88 * light) * BUCKETS));
        const p = paths[bucket];
        p.moveTo(x - (tx * len) / 2, y - (ty * len) / 2);
        p.lineTo(x + (tx * len) / 2, y + (ty * len) / 2);
      }
      ctx.lineCap = "round";
      for (let b = 0; b < BUCKETS; b++) {
        const level = (b + 1) / BUCKETS;
        ctx.lineWidth = 1.4 + level * 1.4;
        ctx.strokeStyle = `rgba(${BLUE[0]},${BLUE[1]},${BLUE[2]},${0.16 + 0.84 * level})`;
        ctx.stroke(paths[b]);
      }
    };

    let raf = 0;
    let last = 0;
    let onScreen = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // About 60 drawings a second at most, whatever the screen's refresh rate.
      if (!frameDue(now, last)) return;
      // A new resolution only resizes the canvas: the dashes keep where they are.
      if (last && pacer.sample(now - last)) {
        dpr = canvasPixelRatio(base, pacer.scale);
        canvasEl.width = Math.round(width * dpr);
        canvasEl.height = Math.round(height * dpr);
      }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      draw(dt);
    };
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sync = () => {
      const run = onScreen && document.visibilityState === "visible" && !still();
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (!run) draw(0);
    };

    measure();
    draw(0);
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            measure();
            draw(0);
          });
    ro?.observe(cardEl);
    ro?.observe(figureEl);
    if (copy.current) ro?.observe(copy.current);
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            sync();
          });
    io?.observe(cardEl);
    const onVisibility = () => sync();
    document.addEventListener("visibilitychange", onVisibility);

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const onMove = (event: PointerEvent) => {
      if (!fine.matches || event.pointerType !== "mouse") return;
      const rect = cardEl.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };
    cardEl.addEventListener("pointermove", onMove, { passive: true });
    cardEl.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      cardEl.removeEventListener("pointermove", onMove);
      cardEl.removeEventListener("pointerleave", onLeave);
    };
    // The refs are stable for the life of the component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
