import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { bringForward } from "@/lib/learn-home";

export type Sheet = {
  id: string;
  /** What its edge says while it lies behind, and the short fact at the edge's end. */
  name: string;
  fact?: ReactNode;
  /** What stands at the top of the sheet when it is in front. */
  head?: ReactNode;
  /** The sheet itself; `front` is true while it is the one in front. */
  body: (front: boolean) => ReactNode;
};

const FALL = 620;

/**
 * Sheets that lie one behind another, each showing its edge. Press an edge: the sheets before it drop
 * away and come back in behind, and the one you chose stands in front.
 */
export function LearnStack({ sheets, label }: { sheets: Sheet[]; label: string }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const falling = useRef<string[]>([]);
  const ids = sheets.map((sheet) => sheet.id);
  // Sheets come and go with the learner's own work; the order they chose stays for the rest.
  const order = [
    ...chosen.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !chosen.includes(id)),
  ];

  function choose(id: string) {
    const at = order.indexOf(id);
    if (at < 1) return;
    falling.current = order.slice(0, at);
    setChosen(bringForward(order, id));
  }

  useLayoutEffect(() => {
    const stage = box.current;
    const fell = falling.current;
    falling.current = [];
    if (!stage || !fell.length || typeof stage.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const edge = parseFloat(getComputedStyle(stage).getPropertyValue("--lh-edge")) || 64;
    fell.forEach((id, i) => {
      const el = stage.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
      if (!el) return;
      const place = (depth: number, more = 0) =>
        `translateY(${(ids.length - 1 - depth) * edge + more}px) scale(${1 - depth * 0.036})`;
      const last = ids.length - fell.length + i;
      el.animate(
        [
          { transform: place(i), zIndex: 20 - i, easing: "cubic-bezier(0.5, 0, 0.9, 0.5)" },
          { transform: place(i, stage.clientHeight), zIndex: 20 - i, offset: 0.48 },
          {
            transform: place(last, 34),
            zIndex: ids.length - last,
            offset: 0.49,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
          { transform: place(last), zIndex: ids.length - last },
        ],
        { duration: FALL },
      );
    });
  });

  return (
    <div
      ref={box}
      className="lh-stack"
      role="group"
      aria-label={label}
      style={{ "--n": sheets.length } as CSSProperties}
    >
      {sheets.map((sheet) => {
        const depth = order.indexOf(sheet.id);
        const front = depth === 0;
        return (
          <article
            key={sheet.id}
            className="lh-sheet"
            data-sheet={sheet.id}
            data-front={front ? "" : undefined}
            style={{ "--d": depth, zIndex: sheets.length - depth } as CSSProperties}
          >
            <button
              type="button"
              className="lh-edge"
              onClick={() => choose(sheet.id)}
              aria-hidden={front || undefined}
              tabIndex={front ? -1 : undefined}
            >
              <span>{sheet.name}</span>
              {sheet.fact ? <span className="lh-fact">{sheet.fact}</span> : null}
            </button>
            {sheet.head}
            <div className="lh-body" inert={!front || undefined}>
              {sheet.body(front)}
            </div>
          </article>
        );
      })}
    </div>
  );
}
