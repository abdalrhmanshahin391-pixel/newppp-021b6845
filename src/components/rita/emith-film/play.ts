// Puts a film's pictures on an SVG element, and remembers whose turn it is. Shared by the free
// conversation's empty board (EmithBoardFilm.tsx) and the pricing page (EmithPricingFilm.tsx).
import type { Fill, Layer } from "./pen.ts";

const NS = "http://www.w3.org/2000/svg";

/** The film after the one this browser started with last time. */
export function nextTurn(key: string, count: number): number {
  try {
    const last = Number(window.localStorage.getItem(key) ?? count - 1);
    const turn = Number.isInteger(last) && last >= 0 ? (last + 1) % count : 0;
    window.localStorage.setItem(key, String(turn));
    return turn;
  } catch {
    return 0;
  }
}

/** Draws layers into `parent`, touching only what changed since the last picture. */
export function painter(parent: SVGElement, paint: Record<Fill, string>) {
  const nodes: { path: SVGPathElement; d: string; fill: string; o: number }[] = [];
  return (layers: Layer[]) => {
    layers.forEach((layer, k) => {
      let node = nodes[k];
      if (!node) {
        const path = parent.appendChild(document.createElementNS(NS, "path"));
        node = nodes[k] = { path, d: "", fill: "", o: 1 };
      }
      if (node.d !== layer.d) node.path.setAttribute("d", (node.d = layer.d));
      const fill = paint[layer.fill];
      if (node.fill !== fill) node.path.setAttribute("fill", (node.fill = fill));
      if (node.o !== layer.o) node.path.setAttribute("opacity", String((node.o = layer.o)));
    });
    for (let k = layers.length; k < nodes.length; k++) {
      if (nodes[k].d) nodes[k].path.setAttribute("d", (nodes[k].d = ""));
    }
  };
}
