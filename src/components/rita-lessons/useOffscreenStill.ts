import { useEffect, type RefObject } from "react";

/** Elements on the path that loop an animation forever. */
const MOVING = ".lp-node, .lp-doodle, .lp-buddy";

/**
 * Holds the path's endless animations still while they are off screen.
 *
 * The path has dozens of looping drawings and three lights running along the road. A browser
 * keeps repainting every one of them on each frame, even the ones scrolled far away, which is
 * what made the page stutter on fast (120/144 Hz) screens. Nothing changes for what is visible:
 * an element only pauses while it is out of sight (with a margin) or the tab is hidden, and it
 * carries on from the same spot when it comes back.
 */
export function useOffscreenStill(board: RefObject<HTMLElement | null>, deps: unknown[]) {
  useEffect(() => {
    const root = board.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const svg = root.querySelector<SVGSVGElement>(":scope > svg");
    let svgVisible = true;
    const syncSvg = () => {
      if (!svg || typeof svg.pauseAnimations !== "function") return;
      if (svgVisible && !document.hidden) svg.unpauseAnimations();
      else svg.pauseAnimations();
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target;
          if (el === svg) {
            svgVisible = entry.isIntersecting;
            syncSvg();
          } else if (entry.isIntersecting) {
            el.removeAttribute("data-offscreen");
          } else {
            el.setAttribute("data-offscreen", "");
          }
        }
      },
      { rootMargin: "200px 0px" },
    );

    const watched = new WeakSet<Element>();
    const watch = (el: Element) => {
      if (watched.has(el)) return;
      watched.add(el);
      io.observe(el);
    };
    const scan = () => root.querySelectorAll(MOVING).forEach(watch);

    if (svg) watch(svg);
    scan();

    // Stops can be added or swapped (editing, unlocking) without the board itself remounting.
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });

    document.addEventListener("visibilitychange", syncSvg);
    return () => {
      document.removeEventListener("visibilitychange", syncSvg);
      mo.disconnect();
      io.disconnect();
      if (svg && typeof svg.unpauseAnimations === "function") svg.unpauseAnimations();
      root
        .querySelectorAll("[data-offscreen]")
        .forEach((el) => el.removeAttribute("data-offscreen"));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
