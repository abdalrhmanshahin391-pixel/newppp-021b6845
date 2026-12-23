// The library's top (Dec 2026, the owner's pick, in place of the cup of tea): a hand-drawn man in a
// brown robe on a dune at night, looking up at one star (star/desert.ts). It draws itself in once
// (3.4s), then his robe, his hair and the sand go on in an 8 second loop. The code and his movement
// are fetched after the page is up; its place is kept, so nothing shifts. It plays only while it is
// on the screen, and a slow device draws half the pictures; reduced motion gets one still picture.
import { useEffect, useRef } from "react";
import { basePixelRatio, budgetPixelRatio } from "@/lib/render-quality";
import type { Figure, View } from "./star/desert";

const FIGURE = "/media/library/desert-star.json";

/** The scene itself, behind the top's words. Goes in PageHero's `art`; decorative. */
export function LibraryStar() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!el || !c) return;
    const gone = new AbortController();
    let request = 0;
    let sizer: ResizeObserver | undefined;
    let watch: IntersectionObserver | undefined;
    const figure = fetch(FIGURE, { signal: gone.signal }).then((answer) => {
      if (!answer.ok) throw new Error(`The library scene answered ${answer.status}`);
      return answer.json() as Promise<Figure>;
    });
    Promise.all([import("./star/desert"), figure]).then(
      ([{ INTRO, LOOP, layout, scene }, pictures]) => {
        if (gone.signal.aborted) return;
        const draw = scene(pictures);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let view: View | undefined;
        let clock = still ? INTRO + 2 : 0;
        let last = 0;
        let cost = 5;
        const measure = () => {
          const { width, height } = el.getBoundingClientRect();
          if (!width || !height) return;
          const ratio = budgetPixelRatio(basePixelRatio(), width, height);
          el.width = Math.round(width * ratio);
          el.height = Math.round(height * ratio);
          c.setTransform(ratio, 0, 0, ratio, 0, 0);
          // The canvas runs on under the words: it is half as tall again as the picture (--ls-art).
          view = layout(width, height, height / 1.5);
          draw(c, clock, view);
        };
        measure();
        el.dataset.ready = "true";
        sizer = new ResizeObserver(measure);
        sizer.observe(el);
        if (still) return;
        const tick = (now: number) => {
          request = requestAnimationFrame(tick);
          const step = last ? now - last : 0;
          // A slow device draws half the pictures at the same speed: the page comes first.
          if (!view || (last && step < (cost > 9 ? 30 : 12))) return;
          last = now;
          clock += Math.min(step, 250) / 1000;
          if (clock >= INTRO + LOOP) clock -= LOOP;
          const from = performance.now();
          draw(c, clock, view);
          cost += (performance.now() - from - cost) * 0.08;
        };
        watch = new IntersectionObserver(([entry]) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entry.isIntersecting) request = requestAnimationFrame(tick);
        });
        watch.observe(el);
      },
      // If the scene can't be fetched, its place stays black; the page itself works as ever.
      () => undefined,
    );
    return () => {
      gone.abort();
      sizer?.disconnect();
      watch?.disconnect();
      cancelAnimationFrame(request);
    };
  }, []);
  return <canvas ref={canvas} className="ls-scene" aria-hidden="true" />;
}

/** The scene's place above the words. Goes in PageHero's `top`. */
export function LibraryStarPlace() {
  return <div className="ls-place" aria-hidden="true" />;
}
