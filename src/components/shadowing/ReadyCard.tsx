import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { ShadowItem } from "@/lib/shadowing/cards";

type Lang = "en" | "ar";
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Which part is ready: one of the sessions, or the cards that are due for a review. */
export type PartId = number | "review";
export type ReadyPart = { id: PartId; items: ShadowItem[]; done: boolean };

/**
 * What is ready to start, with its two buttons: the flashcards page's «Start a session» card. Beside
 * the list on a wide screen, and at the foot of a narrow one, always in reach.
 */
export function ReadyCard({
  lang,
  title,
  under,
  state,
  parts,
  at,
  onTurn,
  children,
  more,
}: {
  lang: Lang;
  title: string;
  /** Where it is from, when its name is a sub-subject's. */
  under: string;
  state: string;
  parts: ReadyPart[];
  at: PartId;
  onTurn: (id: PartId) => void;
  /** The two buttons. */
  children: ReactNode;
  more: ReactNode;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const box = useRef<HTMLOListElement>(null);
  const here = useRef<HTMLLIElement>(null);
  // With many sessions the numbers run on sideways: the one that is ready stands in the middle.
  useLayout(() => {
    const [strip, one] = [box.current, here.current];
    if (!strip || !one) return;
    const [a, b] = [strip.getBoundingClientRect(), one.getBoundingClientRect()];
    strip.scrollBy({ left: b.left + b.width / 2 - a.left - a.width / 2 });
  }, [at, title, parts.length]);
  return (
    <section className="sh-ready" aria-label={t("Ready to start", "جاهز للبدء")}>
      <div className="sh-what">
        {under && (
          <p className="sh-under">
            <bdi>{under}</bdi>
          </p>
        )}
        <h2 className="sh-title">
          <bdi>{title}</bdi>
        </h2>
        <p className="sh-lead" role="status">
          {state}
        </p>
      </div>
      {parts.length > 1 && (
        <ol className="sh-parts" ref={box} aria-label={t("Sessions", "الجلسات")}>
          {parts.map((part) => (
            <li key={part.id} ref={part.id === at ? here : undefined}>
              <button
                type="button"
                className={part.id === "review" ? "is-review" : undefined}
                data-done={part.done || undefined}
                aria-pressed={part.id === at}
                aria-label={
                  part.id === "review"
                    ? t(`Review ${part.items.length}`, `مراجعة ${part.items.length}`)
                    : t(
                        `Session ${part.id + 1}${part.done ? ", finished" : ""}`,
                        `الجلسة ${part.id + 1}${part.done ? "، خلصتها" : ""}`,
                      )
                }
                onClick={() => onTurn(part.id)}
              >
                {part.id === "review"
                  ? t(`Review ${part.items.length}`, `مراجعة ${part.items.length}`)
                  : part.id + 1}
              </button>
            </li>
          ))}
        </ol>
      )}
      {children}
      <p className="sh-more">{more}</p>
    </section>
  );
}
