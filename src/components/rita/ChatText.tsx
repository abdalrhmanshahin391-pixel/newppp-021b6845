import { Volume2 } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { parseParagraph, splitParagraphs, textDirection, type ChatSegment } from "./chat-text";
import { revealMask, revealTokens, tokenDirection } from "./chat-reveal";
import { RitaSheet } from "./RitaSheet";
import "./chat-reveal.css";

/**
 * Where a line being written is now, in shown characters (chat-reveal.ts): its edge (`cursor`)
 * and how far its letters are full (`solid`). The clock (ChatReveal.tsx) moves them every frame
 * and calls each painter, which draws them onto the words without a React render.
 */
export type RevealFrame = { cursor: number; solid: number; painters: Set<() => void> };

/** A line being written: how many of its pieces show, from which piece they are drawn in, and
 *  the frame that says how far the drawing has got. */
export type ChatReveal = { visible: number; animateFrom: number; frame: RevealFrame };

/**
 * One chat message, set out cleanly: it reads in the direction of its main
 * language, **bold** shows as bold, and foreign words inside an Arabic sentence
 * (German, English) are set apart as small pink chips so the word being
 * taught stands out and keeps its own letter order.
 */
export function ChatText({
  text,
  className = "",
  onPhrase,
  interruptedAt,
  reveal,
}: {
  text: string;
  className?: string;
  /** When given, foreign words become small buttons that open the word window. */
  onPhrase?: (phrase: string) => void;
  interruptedAt?: number | null;
  /**
   * While the line is being written (ChatReveal.tsx): only its first pieces show, word by word
   * (chat-reveal.ts). Not for a line with a sheet or a stop mark: those are shown whole.
   */
  reveal?: ChatReveal;
}) {
  // A long answer: the spoken sentence, then the written sheet laid out like the guide.
  const { speech, sheet } = splitSheet(text);
  if (sheet || speech !== text) {
    return (
      <div className={className}>
        {speech.trim() && (
          <ChatText text={speech.trim()} onPhrase={onPhrase} interruptedAt={interruptedAt} />
        )}
        {sheet && <RitaSheet sheet={sheet} onPhrase={onPhrase} />}
      </div>
    );
  }
  if (interruptedAt !== null && interruptedAt !== undefined && interruptedAt < text.length) {
    const heard = text.slice(0, Math.max(0, interruptedAt));
    const unheard = text.slice(Math.max(0, interruptedAt));
    return (
      <div className={className}>
        {heard && <ChatText text={heard} onPhrase={onPhrase} />}
        <div className="mt-1 border-l-2 border-[var(--pp-line)] pl-3 opacity-45">
          <span className="mb-1 block text-xs font-semibold">توقفت هنا</span>
          <ChatText text={unheard} onPhrase={onPhrase} />
        </div>
      </div>
    );
  }
  if (reveal)
    return <RevealedText text={text} className={className} onPhrase={onPhrase} reveal={reveal} />;
  const direction = textDirection(text);
  const paragraphs = splitParagraphs(text);
  return (
    <div dir={direction} lang={direction === "rtl" ? "ar" : undefined} className={className}>
      {paragraphs.map((paragraph, paragraphIndex) => {
        // Each paragraph reads in its own direction (an Arabic line and an
        // English line can share a message).
        const own = paragraphs.length > 1 ? textDirection(paragraph) : direction;
        return (
          <p key={paragraphIndex} dir={own} className={paragraphIndex > 0 ? "mt-2" : undefined}>
            {parseParagraph(paragraph, own).map((segment, index) =>
              renderSegment(segment, index, own, onPhrase),
            )}
          </p>
        );
      })}
    </div>
  );
}

/** One segment of a paragraph: a foreign chip, a bold phrase or word, or plain words. */
function renderSegment(
  segment: ChatSegment,
  index: number,
  own: "rtl" | "ltr",
  onPhrase?: (phrase: string) => void,
): ReactNode {
  if (segment.kind === "foreign")
    return onPhrase ? (
      <button
        key={index}
        type="button"
        dir="ltr"
        onClick={() => onPhrase(segment.value)}
        aria-label={`${segment.value}: translation and pronunciation`}
        className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-[var(--pp-accent-soft)] px-2 py-px align-baseline font-semibold leading-7 text-[var(--pp-ink)] transition-colors hover:bg-[#f4f4f8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--pp-ink)]"
      >
        {segment.value}
        <Volume2 size={12} aria-hidden="true" className="text-[var(--pp-accent-text)]" />
      </button>
    ) : (
      <bdi
        key={index}
        dir="ltr"
        className="inline-block rounded-md bg-[var(--pp-accent-soft)] px-1.5 font-semibold leading-7 text-[var(--pp-ink)]"
      >
        {segment.value}
      </bdi>
    );
  if (segment.kind === "bold" && onPhrase && own === "ltr")
    return (
      <button
        key={index}
        type="button"
        onClick={() => onPhrase(segment.value)}
        aria-label={`${segment.value}: translation and pronunciation`}
        className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-[var(--pp-accent-soft)] px-2 py-px align-baseline font-bold hover:bg-[#f4f4f8]"
      >
        {segment.value}
        <Volume2 size={12} aria-hidden="true" className="text-[var(--pp-accent-text)]" />
      </button>
    );
  if (segment.kind === "bold")
    return (
      <strong key={index} className="font-bold">
        {segment.value}
      </strong>
    );
  return <span key={index}>{segment.value}</span>;
}

/**
 * The line while it is being written: the same paragraphs, segments and chips as the finished
 * line, cut into words (chat-reveal.ts). Only the pieces the edge has reached are there. The ones
 * from `animateFrom` on are drawn in by a soft mask that sweeps across their letters, from the
 * first letter to the last in the way they read: full behind the edge, light at it, nothing past
 * it (chat-reveal's revealMask). Whole words keep their joined Arabic shapes. The mask is set
 * straight on each word every frame (the painter below), before the page paints, so a new word
 * never flashes in full. Each piece keeps its place (its key), so a word already there stays.
 */
function RevealedText({
  text,
  className,
  onPhrase,
  reveal,
}: {
  text: string;
  className: string;
  onPhrase?: (phrase: string) => void;
  reveal: ChatReveal;
}) {
  const direction = textDirection(text);
  const all = revealTokens(text);
  const tokens = all.slice(0, Math.max(0, reveal.visible));
  const spans = useRef<(HTMLSpanElement | null)[]>([]);
  const masks = useRef(new WeakMap<HTMLElement, string>());
  const { frame, animateFrom } = reveal;

  const paint = useCallback(() => {
    for (let index = animateFrom; index < tokens.length; index += 1) {
      const element = spans.current[index];
      if (!element) continue;
      const token = tokens[index];
      const mask =
        revealMask(
          token.start,
          token.value.length,
          frame.solid,
          frame.cursor,
          tokenDirection(token),
        ) ?? "";
      if (masks.current.get(element) === mask) continue;
      masks.current.set(element, mask);
      element.style.setProperty("-webkit-mask-image", mask || null);
      element.style.setProperty("mask-image", mask || null);
    }
    // tokens is rebuilt each render; text and visible say when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, reveal.visible, animateFrom, frame]);

  useLayoutEffect(() => {
    paint();
    frame.painters.add(paint);
    return () => {
      frame.painters.delete(paint);
    };
  }, [frame, paint]);

  const paragraphs: { direction: "rtl" | "ltr"; pieces: ReactNode[] }[] = [];
  tokens.forEach((token, index) => {
    const paragraph = (paragraphs[token.paragraph] ??= { direction: token.direction, pieces: [] });
    const segment: ChatSegment =
      token.kind === "foreign"
        ? { kind: "foreign", value: token.value, strong: token.strong }
        : { kind: token.kind === "phrase" ? "bold" : token.kind, value: token.value };
    paragraph.pieces.push(
      <span
        key={index}
        ref={(element) => {
          spans.current[index] = element;
        }}
        className={index >= animateFrom ? "cx-rv" : undefined}
      >
        {token.kind === "text" ? token.value : renderSegment(segment, 0, token.direction, onPhrase)}
      </span>,
    );
  });
  return (
    <div dir={direction} lang={direction === "rtl" ? "ar" : undefined} className={className}>
      {paragraphs.map((paragraph, paragraphIndex) =>
        paragraph ? (
          <p
            key={paragraphIndex}
            dir={paragraph.direction}
            className={paragraphIndex > 0 ? "mt-2" : undefined}
          >
            {paragraph.pieces}
          </p>
        ) : null,
      )}
    </div>
  );
}
