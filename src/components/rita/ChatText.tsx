import { Volume2 } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { splitSheet } from "@/lib/rita-sheet";
import { currentSpokenLanguage } from "@/hooks/useLearnerLanguage";
import { exampleSentences, layoutMessage, rtlLanguage, type ChatSegment } from "./chat-text";
import { revealTokens, type RevealToken } from "./chat-reveal";
import { RitaSheet } from "./RitaSheet";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import "./chat-reveal.css";
import "./chat-text.css";

/** A line being written: how many of its pieces show, and from which piece on they fade in
 *  (pieces already there when the line first showed do not fade in again). */
export type ChatReveal = { visible: number; animateFrom: number };

/**
 * One chat message, set out cleanly (chat-text.ts decides how): each paragraph reads in the
 * direction of its language, **bold** shows as bold, a foreign phrase inside an Arabic sentence
 * (German, English) stands out and stays whole in its own order, and a whole foreign example goes
 * on a line of its own, left to right.
 */
export function ChatText({
  text,
  className = "",
  onPhrase,
  interruptedAt,
  reveal,
  inline = false,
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
  /** The learner's own words: every phrase stays inside the sentence, whatever its length. */
  inline?: boolean;
}) {
  const ui = useUiLanguage();
  // A long answer: the spoken sentence, then the written sheet laid out like the guide.
  const { speech, sheet } = splitSheet(text);
  if (sheet || speech !== text) {
    return (
      <div className={className}>
        {speech.trim() && (
          <ChatText
            text={speech.trim()}
            onPhrase={onPhrase}
            interruptedAt={interruptedAt}
            inline={inline}
          />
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
        {heard && <ChatText text={heard} onPhrase={onPhrase} inline={inline} />}
        <div className="mt-1 border-l-2 border-[var(--pp-line)] pl-3 opacity-45">
          <span className="mb-1 block text-xs font-semibold">
            {ui === "ar" ? "توقفت هنا" : "Stopped here"}
          </span>
          <ChatText text={unheard} onPhrase={onPhrase} inline={inline} />
        </div>
      </div>
    );
  }
  if (reveal)
    return (
      <RevealedText
        text={text}
        className={className}
        onPhrase={onPhrase}
        reveal={reveal}
        inline={inline}
      />
    );
  const { direction, paragraphs } = layoutMessage(text, inline);
  return (
    <div
      dir={direction}
      lang={direction === "rtl" ? rtlLanguage(currentSpokenLanguage()) : undefined}
      className={className}
    >
      {paragraphs.map((paragraph, paragraphIndex) => (
        // Each paragraph reads in its own direction (an Arabic line and an English line can share
        // a message).
        <p
          key={paragraphIndex}
          dir={paragraph.direction}
          className={paragraphIndex > 0 ? "mt-2" : undefined}
        >
          {paragraph.segments.map((segment, index) =>
            renderSegment(segment, index, paragraph.direction, onPhrase),
          )}
        </p>
      ))}
    </div>
  );
}

/**
 * A foreign example on its own line. Each of its sentences opens the word window by itself. While
 * it is being written `words` are the ones said so far.
 */
function ExampleLine({
  value,
  onPhrase,
  words,
}: {
  value: string;
  onPhrase?: (phrase: string) => void;
  words?: { key: number; value: string; fresh: boolean }[];
}) {
  const shown = words ? words.reduce((total, word) => total + word.value.length, 0) : value.length;
  let start = 0;
  let at = 0;
  let next = 0;
  return (
    <span className="cx-example" dir="ltr">
      {exampleSentences(value).map((sentence, index) => {
        const from = start;
        const end = (start += sentence.length);
        if (from >= shown) return null;
        const pieces: ReactNode[] = [];
        if (words)
          for (; next < words.length && at < end; next += 1) {
            const word = words[next];
            at += word.value.length;
            pieces.push(
              <span key={word.key} className={word.fresh ? "cx-rv-in" : undefined}>
                {word.value}
              </span>,
            );
          }
        const said = sentence.trim();
        const body = words ? pieces : sentence;
        if (!onPhrase) return <span key={index}>{body}</span>;
        const open = () => {
          if (!document.getSelection()?.toString()) onPhrase(said);
        };
        return (
          <span
            key={index}
            role="button"
            tabIndex={0}
            aria-label={`${said}: translation and pronunciation`}
            className="cx-sentence"
            onClick={open}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onPhrase(said);
            }}
          >
            {body}
          </span>
        );
      })}
    </span>
  );
}

/** One segment of a paragraph: a foreign chip, a bold phrase or word, or plain words. */
function renderSegment(
  segment: ChatSegment,
  index: number,
  own: "rtl" | "ltr",
  onPhrase?: (phrase: string) => void,
): ReactNode {
  if (segment.kind === "foreign" && segment.line)
    return <ExampleLine key={index} value={segment.value} onPhrase={onPhrase} />;
  if (segment.kind === "aside")
    return (
      <bdi key={index} dir="rtl">
        {segment.value}
      </bdi>
    );
  if (segment.kind === "foreign" && (segment.lead || segment.tail)) {
    const { lead, tail, ...phrase } = segment;
    return (
      <span key={index} className="cx-keep">
        {lead}
        {renderSegment(phrase, 0, own, onPhrase)}
        {tail}
      </span>
    );
  }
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
  inline,
}: {
  text: string;
  className: string;
  onPhrase?: (phrase: string) => void;
  reveal: ChatReveal;
  inline: boolean;
}) {
  const { direction, paragraphs: full } = layoutMessage(text, inline);
  const tokens = revealTokens(text, inline).slice(0, Math.max(0, reveal.visible));
  const { animateFrom } = reveal;

  const paragraphs: { direction: "rtl" | "ltr"; pieces: ReactNode[] }[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const paragraph = (paragraphs[token.paragraph] ??= { direction: token.direction, pieces: [] });
    const fresh = index >= animateFrom;
    if (token.kind === "example") {
      // The words of one example so far, together on their line.
      const words = [];
      const same = (other: RevealToken | undefined) =>
        other?.paragraph === token.paragraph && other.segment === token.segment;
      const key = index;
      for (; same(tokens[index]); index += 1)
        words.push({ key: index, value: tokens[index].value, fresh: index >= animateFrom });
      index -= 1;
      paragraph.pieces.push(
        <ExampleLine
          key={key}
          value={full[token.paragraph].segments[token.segment].value}
          onPhrase={onPhrase}
          words={words}
        />,
      );
      continue;
    }
    const segment: ChatSegment =
      token.kind === "foreign"
        ? {
            kind: "foreign",
            value: token.value,
            strong: token.strong,
            lead: token.lead,
            tail: token.tail,
          }
        : { kind: token.kind === "phrase" ? "bold" : token.kind, value: token.value };
    paragraph.pieces.push(
      <span key={index} className={fresh ? "cx-rv-in" : undefined}>
        {token.kind === "text" ? token.value : renderSegment(segment, 0, token.direction, onPhrase)}
      </span>,
    );
  }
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
