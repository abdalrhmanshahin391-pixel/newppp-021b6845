import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import type { ShadowItem, ShadowLang } from "@/lib/shadowing/cards";
import type { Mark, Marks } from "@/lib/shadowing/progress";
import { plainText } from "./CardText";

/**
 * A line: in the shadow until its card is said right (or ticked), then lit; amber when it went wrong
 * and waits to be said again. The same three everywhere in Shadowing.
 */
export type Light = "dim" | "lit" | "amber";
export const lightOf = (mark: Mark | undefined): Light =>
  !mark ? "dim" : mark[2] ? "amber" : "lit";

/**
 * The line under a name, which is how far it is learned: every card said right inks a little more of
 * it, and amber is what comes back. It takes no room of its own, since a row has a line anyway.
 */
export function InkLine({ items, marks }: { items: ShadowItem[]; marks: Marks }) {
  const lights = items.map((item) => lightOf(marks[item.key]));
  const share = (light: Light) =>
    `${(100 * lights.filter((one) => one === light).length) / (items.length || 1)}%`;
  return (
    <span className="sh-ink" aria-hidden="true">
      <i style={{ width: share("lit") }} />
      <i data-light="amber" style={{ width: share("amber") }} />
    </span>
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

/** The sentences of a session as the lines of a page; they are inked one after another. */
export function PageLines({ lines }: { lines: PageLine[] }) {
  return (
    <span className="sh-lines" data-few={lines.length <= FEW || undefined}>
      {lines.map((line, n) => (
        <span key={line.key} data-light={line.light} style={{ "--n": n } as CSSProperties}>
          <bdi dir="ltr" lang={line.lang}>
            {plainText(line.text)}
          </bdi>
          {line.note && <small>{line.note}</small>}
        </span>
      ))}
    </span>
  );
}

/** The words on one side, the page on the other: how a session ends. */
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
