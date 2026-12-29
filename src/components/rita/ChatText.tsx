import { Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { currentSpokenLanguage } from "@/hooks/useLearnerLanguage";
import {
  parseParagraph,
  rtlLanguage,
  splitParagraphs,
  textDirection,
  type ChatSegment,
} from "./chat-text";
import { revealTokens } from "./chat-reveal";
import { RitaSheet } from "./RitaSheet";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import "./chat-reveal.css";

/** A line being written: how many of its pieces show, and from which piece on they fade in
 *  (pieces already there when the line first showed do not fade in again). */
export type ChatReveal = { visible: number; animateFrom: number };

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
  const ui = useUiLanguage();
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
          <span className="mb-1 block text-xs font-semibold">
            {ui === "ar" ? "توقفت هنا" : "Stopped here"}
          </span>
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
    <div
      dir={direction}
      lang={direction === "rtl" ? rtlLanguage(currentSpokenLanguage()) : undefined}
      className={className}
    >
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
 * line, cut into words (chat-reveal.ts). Only the words said so far are there; each new one
 * fades in whole (chat-reveal.css), so Arabic keeps its joined shapes and no word is ever shown
 * half drawn. Each piece keeps its place (its key), so a word already there stays as it is.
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
  const tokens = revealTokens(text).slice(0, Math.max(0, reveal.visible));
  const { animateFrom } = reveal;

  const paragraphs: { direction: "rtl" | "ltr"; pieces: ReactNode[] }[] = [];
  tokens.forEach((token, index) => {
    const paragraph = (paragraphs[token.paragraph] ??= { direction: token.direction, pieces: [] });
    const segment: ChatSegment =
      token.kind === "foreign"
        ? { kind: "foreign", value: token.value, strong: token.strong }
        : { kind: token.kind === "phrase" ? "bold" : token.kind, value: token.value };
    paragraph.pieces.push(
      <span key={index} className={index >= animateFrom ? "cx-rv-in" : undefined}>
        {token.kind === "text" ? token.value : renderSegment(segment, 0, token.direction, onPhrase)}
      </span>,
    );
  });
  return (
    <div
      dir={direction}
      lang={direction === "rtl" ? rtlLanguage(currentSpokenLanguage()) : undefined}
      className={className}
    >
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
