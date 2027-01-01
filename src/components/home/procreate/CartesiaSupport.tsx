import { useEffect, useRef, useState } from "react";
import { useDotField } from "@/components/page-hero/useDotField";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";
import { useOnceInView } from "./ag-hooks";
import { Typed } from "./ag-motion";
import "./cartesia-support.css";

/**
 * Cartesia's own symbol, the file the owner sent, as it is: never redrawn, recoloured, turned,
 * cropped or given an effect. It stands alone on a plain black card (the owner's wish), so the file
 * has to be a transparent one; everything else keeps off the card.
 */
const LOGO = "/home/cartesia/cartesia-symbol.png";

/** White paper and Uzywa's blue, as at the top of the page. */
const PAINT: Record<Fill, string> = {
  ink: "#121117",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
/** Seconds Emith takes to draw herself in, and the least time between two of her pictures (ms). */
const DRAW_IN = 1.4;
const STEP = 30;

/** Emith with her flowers (emith-film/thanks.ts), fetched when the section is near. */
function EmithThanks() {
  const art = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);
  useEffect(() => {
    const svg = art.current;
    const group = lines.current;
    if (!svg || !group) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    const start = async () => {
      const { thanksFilm } = await import("@/components/rita/emith-film/thanks");
      if (gone) return;
      const film = thanksFilm(1.25);
      const paint = painter(group, PAINT);
      svg.dataset.film = "on";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        paint(film.scene(film.still));
        return;
      }
      let clock = 0;
      let last = 0;
      const tick = (now: number) => {
        request = requestAnimationFrame(tick);
        const step = last ? now - last : 0;
        if (last && step < STEP) return;
        last = now;
        clock += Math.min(step, 100) / 1000;
        // The pen's wobble, about nine times a second.
        const seed = Math.floor(clock * 8.7) % 6;
        paint(film.scene(Math.max(0, clock - DRAW_IN), seed, Math.min(1, clock / DRAW_IN)));
      };
      watch = new IntersectionObserver(
        (entries) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entries[entries.length - 1].isIntersecting) request = requestAnimationFrame(tick);
        },
        { threshold: 0.3 },
      );
      watch.observe(svg);
    };
    // If the drawing can't be fetched, the words and the logo say it by themselves.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        start().catch(() => undefined);
      },
      { rootMargin: "600px 0px" },
    );
    near.observe(svg);
    return () => {
      gone = true;
      near.disconnect();
      watch?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
    };
  }, []);
  return (
    <svg
      ref={art}
      className="uz-ct-emith"
      viewBox="-196 -412 310 420"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={lines} />
    </svg>
  );
}

/**
 * Right under the owner's film: thank you, Cartesia, for supporting Uzywa (the owner's words, Jan
 * 2027; in English for every visitor, at the owner's wish). Their logo on the left, alone on a black
 * card, with the home hero's field of marks gathered in a ring round it; on the right the words, typed
 * in once, and Emith on top of them with flowers, bowing. Reduced motion: the words, one picture.
 */
const NIGHT = typeof window !== "undefined" && window.location.search.includes("night");
if (NIGHT) Object.assign(PAINT, { ink: "#33333f", bg: "#fafaf8", blue: "#3c82f6", sky: "#9dbcff" });
export function CartesiaSupport() {
  const section = useRef<HTMLElement>(null);
  const field = useRef<HTMLCanvasElement>(null);
  const middle = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(false);
  const grid = useOnceInView<HTMLDivElement>(0.8, () => setShown(true));
  useDotField(section, field, NIGHT ? "#fff" : "#121117", middle);

  return (
    <section ref={section} className="uz-ct" data-night={NIGHT || undefined} dir="ltr" lang="en" aria-labelledby="uz-ct-title">
      <canvas ref={field} className="uz-ct-field" aria-hidden="true" />
      <div ref={grid} className="uz-ct-grid" data-shown={shown || undefined}>
        <div className="uz-ct-card">
          <span ref={middle} className="uz-ct-middle" aria-hidden="true" />
          <img
            className="uz-ct-logo"
            src={LOGO}
            alt="Cartesia’s logo"
            width={600}
            height={600}
            decoding="async"
          />
        </div>
        <div className="uz-ct-words">
          <EmithThanks />
          <h2 id="uz-ct-title" className="uz-ct-title">
            <Typed as="span" className="uz-ct-big" text="Thank you, Cartesia" />{" "}
            <span className="uz-ct-for">for supporting Uzywa.</span>
          </h2>
        </div>
      </div>
    </section>
  );
}
