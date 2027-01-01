import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import type { ShadowItem, ShadowLang } from "@/lib/shadowing/cards";
import type { Mark, Marks } from "@/lib/shadowing/progress";
import { plainText } from "./CardText";

/**
 * A line of a page: in the shadow until its card is said right (or ticked), then lit; amber when it
 * went wrong and waits to be said again. The same three everywhere on the Shadowing page.
 */
export type Light = "dim" | "lit" | "amber";
export const lightOf = (mark: Mark | undefined): Light =>
  !mark ? "dim" : mark[2] ? "amber" : "lit";

/** How many lines a small page can hold. */
const LINES = 30;
type Bar = { long: number; lit: number; amber: number };

/** The cards as the lines of a small page; with more cards than lines, a line stands for several. */
function barsOf(items: ShadowItem[], marks: Marks): Bar[] {
  const each = Math.max(1, Math.ceil(items.length / LINES));
  const longest = Math.max(12, ...items.map((item) => Math.min(60, item.text.length)));
  return Array.from({ length: Math.ceil(items.length / each) }, (_, n) => {
    const some = items.slice(n * each, (n + 1) * each);
    const lights = some.map((item) => lightOf(marks[item.key]));
    const letters = some.reduce((sum, item) => sum + Math.min(60, item.text.length), 0);
    return {
      long: 0.3 + 0.7 * (letters / some.length / longest),
      lit: lights.filter((one) => one === "lit").length / some.length,
      amber: lights.filter((one) => one === "amber").length / some.length,
    };
  });
}

/** A page from afar: its sentences as lines as long as they are, lit as far as they are learned. */
export function SmallPage({ items, marks }: { items: ShadowItem[]; marks: Marks }) {
  const bars = barsOf(items, marks);
  const line = (n: number, from: number, to: number) => `M${from} ${n * 5 + 2}H${to}`;
  const draw = (part: (bar: Bar) => [number, number]) =>
    bars
      .map((bar, n) => {
        const [from, to] = part(bar);
        return to - from > 0.01 ? line(n, 2 + from * 96 * bar.long, 2 + to * 96 * bar.long) : "";
      })
      .join("");
  return (
    <svg
      className="sh-small"
      viewBox={`0 0 100 ${LINES * 5}`}
      preserveAspectRatio="xMinYMin meet"
      aria-hidden="true"
    >
      <path d={draw(() => [0, 1])} data-light="dim" />
      <path d={draw((bar) => [0, bar.lit])} data-light="lit" />
      <path d={draw((bar) => [bar.lit, bar.lit + bar.amber])} data-light="amber" />
    </svg>
  );
}

/** So few sentences are written larger, and the page is only as tall as they are. */
const FEW = 8;
export type PageLine = {
  key: string;
  text: string;
  lang: ShadowLang;
  light: Light;
  /** A word at the end of the line: when the card comes back. */
  note?: string;
};

/** The page close by: the sentences themselves. What does not fit fades out at its foot. */
export function PageLines({ lines, rising }: { lines: PageLine[]; rising?: boolean }) {
  return (
    <span
      className="sh-lines"
      data-rising={rising || undefined}
      data-few={lines.length <= FEW || undefined}
    >
      {lines.map((line, n) => (
        <span
          key={line.key}
          data-light={line.light}
          style={rising ? ({ "--n": n } as CSSProperties) : undefined}
        >
          <bdi dir="ltr" lang={line.lang}>
            {plainText(line.text)}
          </bdi>
          {line.note && <small>{line.note}</small>}
        </span>
      ))}
    </span>
  );
}

/** The words on one side, the page on the other: how Shadowing opens, and how a session ends. */
export function Spread({ words, page }: { words: ReactNode; page: ReactNode }) {
  return (
    <section className="sh-spread">
      <div className="sh-words">{words}</div>
      {page}
    </section>
  );
}

/** The round tick of a card; filled when its button is checked. */
export const TickMark = () => (
  <i className="sh-mark" aria-hidden="true">
    <Check strokeWidth={3} />
  </i>
);
