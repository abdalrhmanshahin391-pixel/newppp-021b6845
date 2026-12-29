// The study circle (Emith) on the free conversation's page (Dec 2026). One circle for the whole call,
// there from the moment the call opens, and on a saved conversation: on the live site it came only
// with the first grammar board, and only the board could be selected. It works on what is selected
// on the board (FreeTalkBoard.tsx reports it) or in the chat (any part of one line, Uzywa's or the
// learner's, marked data-chat-line): the newest selection wins. On a wide screen it floats over the
// chat and the board, as in the lessons; on a phone over the chat, above the message field, and on
// the board while its sheet is open. Its wheel has five slices (FREE_TALK_RING); «فهّمني» teaches
// every selected word in writing, in the practice window (free-talk-explain.ts), so the call goes on
// untouched; «فكّك الجملة» is answered aloud in the call. What the others get is laid out in
// free-talk-emith.ts. The word window («معنى ونطق») opens at the stage's bottom right, styled by
// study-meaning.css.
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { FloatingOrb, type OrbState } from "@/components/rita-study/FloatingOrb";
import { FloatingWindow, WindowDots } from "@/components/rita-study/FloatingWindow";
import { snapToEdge, type OrbPosition } from "@/components/rita-study/orb-position";
import { RadialMenu, type RadialHandle } from "@/components/rita-study/RadialMenu";
import {
  actionItem,
  explainsInLine,
  kindLabel,
  languageFromId,
  languageItems,
  wheelLearner,
  wheelReason,
  type RadialItem,
} from "@/components/rita-study/radial-items";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { readReplySelection } from "@/components/rita-study/reply-selection";
import type { PageSelection } from "@/components/rita-study/selection";
import { StudyPracticeBody, type PracticeView } from "@/components/rita-study/StudyPracticePanel";
import { attachTechSelect, drawSelectionFx } from "@/components/rita-study/tech-select";
import { installSoundUnlock, setSoundOn, soundOn } from "@/components/rita-study/tech-sound";
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { circleLine, VOICE_SLICES, type FreeBoard, type VoiceSlice } from "@/lib/free-talk-board";
import { boardExplain, boardMakeCards, boardMakeMcq } from "@/lib/free-talk-board.functions";
import {
  boardSource,
  CHAT_LINE,
  chatSource,
  classifyBoardSelection,
  classifyChatSelection,
  freeTalkActions,
  selectionHint,
  type ChatLine,
  type EmithSource,
} from "@/lib/free-talk-emith";
import { boardLesson, chatLesson } from "@/lib/free-talk-explain";
import { courseLanguage } from "@/lib/course-language";
import { spokenExplanation } from "@/lib/explanation-language";
import { getActiveLanguage } from "@/lib/language-scope";
import { fetchEarly } from "@/lib/voice/maker";
import { guideSegmentMap, type GuideSegment } from "@/lib/guides/guide-blocks";
import type { LearningItem } from "@/lib/rita-learning";
import type { PracticeAction, SelectionKind, StudyAction } from "@/lib/study/study-actions";
import {
  cardStylesFor,
  practiceNote,
  practiceTitle,
  type CardStyle,
  type StudyCard,
} from "@/lib/study/study-practice";
import { toast } from "@/lib/toast";
import { ChatText } from "./ChatText";
import { PhraseDialog } from "./PhraseDialog";
import "@/components/rita-study/study-meaning.css";

/** Where the circle is: over the whole call (a wide screen), over the chat, or on the open sheet. */
export type EmithPlace = "stage" | "chat" | "sheet";

/** A selection on the board, with the board it is on (FreeTalkBoard reports it). */
export type BoardPick = { board: FreeBoard; selection: PageSelection };

type ChatPick = { exact: string; line: ChatLine; range: Range; takenAt: number };

type Current = { where: "board"; pick: BoardPick } | { where: "chat"; pick: ChatPick };

/** Each place keeps the circle where the learner left it; until then, its own spot. */
const PLACES: Record<EmithPlace, { key: string; spot: OrbPosition }> = {
  // Near the bottom, just on the board's side of the divider (as in the lessons; see spotIn).
  stage: { key: "uzyra-call-orb", spot: { x: 0.62, y: 0.9 } },
  // The bottom corner on the learner's side, above the message field.
  chat: { key: "uzyra-chat-orb", spot: { x: 0.04, y: 1 } },
  // The board's bottom-left corner, away from where a line starts.
  sheet: { key: "uzyra-board-orb", spot: { x: 0.04, y: 0.9 } },
};

/** The place's own spot; over the whole call, just past the divider wherever the learner left it. */
function spotIn(place: EmithPlace, host: HTMLElement | null): OrbPosition {
  const board = place === "stage" ? host?.querySelector(".ft-board-side") : null;
  if (!host || !board) return PLACES[place].spot;
  const area = host.getBoundingClientRect();
  const x = (board.getBoundingClientRect().left - area.left + 16) / Math.max(area.width - 56, 1);
  return { x: Math.min(1, Math.max(0, x)), y: PLACES.stage.spot.y };
}

function readOrb(place: EmithPlace, host: HTMLElement | null): OrbPosition {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PLACES[place].key) ?? "null") as unknown;
    if (raw && typeof raw === "object") {
      const { x, y } = raw as Record<string, unknown>;
      if (typeof x === "number" && typeof y === "number") return { x, y };
    }
  } catch {
    /* its own spot */
  }
  return spotIn(place, host);
}

type HighlightWindow = Window & {
  CSS?: { highlights?: Map<string, unknown> };
  Highlight?: new (...ranges: Range[]) => unknown;
};

/** Keeps the selected part of the chat marked after the browser's own selection goes (iPhone). */
function markChat(range: Range | null): void {
  const target = window as HighlightWindow;
  const highlights = target.CSS?.highlights;
  if (!highlights) return;
  if (!range || !target.Highlight) highlights.delete("ft-sel-chat");
  else highlights.set("ft-sel-chat", new target.Highlight(range));
}

/** The chat selection inside `root`: its line, whose it is and the line before; or a problem. */
function readChat(root: HTMLElement): ChatPick | { problem: string } | null {
  const read = readReplySelection(root, {
    scope: CHAT_LINE,
    problem: tl("حدّد من رسالة وحدة.", "Select from one message."),
  });
  if (!read || "problem" in read) return read;
  const start = read.range.startContainer;
  const element = (start instanceof Element ? start : start.parentElement)?.closest(CHAT_LINE);
  if (!element) return null;
  const lines = [...root.querySelectorAll(CHAT_LINE)];
  const at = lines.indexOf(element);
  const before = at > 0 ? (lines[at - 1].textContent ?? "") : "";
  return {
    exact: read.exact,
    range: read.range,
    takenAt: read.takenAt,
    line: {
      who: element.getAttribute("data-chat-line") === "you" ? "you" : "rita",
      text: read.reply,
      before,
    },
  };
}

/** A line in the learner's own language (Settings, «لغتك»): Arabic, or English. */
function tl(ar: string, en: string): string {
  return wheelLearner() === "en" ? en : ar;
}

const voiceReason = () =>
  tl("ابدأ المكالمة، ويوزيوا بتجاوبك بالصوت", "Start the call and Uzywa answers you aloud");
const busyReason = () =>
  tl("استنّى لحد ما يخلص تجهيز التدريب الحالي", "Wait until the current practice is ready");

/**
 * The circle's wheel, each slice in its own colour, clockwise from the top: «فهّمني» (Dec 27 2026,
 * the owner's ask: explain it as the lessons and books do), then the four they kept on Dec 18:
 * meaning and sound, flashcards, practice, and «فكّك الجملة» (answered aloud in the call). They took
 * off «جرّبها بصوتك», «بالعربي», «ليش هيك؟» and «انتبه للغلطة».
 */
const FREE_TALK_RING: StudyAction[] = ["gist", "meaning", "make_cards", "make_mcq", "word_by_word"];

/** «فهّمني»'s answer in the window. */
type ExplainView = {
  id: string;
  status: "loading" | "error" | "ready";
  text: string;
  /** What was asked: its words are shown over the answer, and it can be tried again. */
  data: ExplainRequest;
};
type ExplainRequest = {
  quote: string;
  list: boolean;
  context: string;
  /** The wheel's choice, and the learner's own language ("hi"). */
  language: string;
  learner: string;
};

function emithRing(options: {
  actions: StudyAction[];
  live: boolean;
  making: boolean;
}): RadialItem[] {
  const { actions, live, making } = options;
  return FREE_TALK_RING.map((action) => {
    const voice = action in VOICE_SLICES;
    const practice = action === "make_cards" || action === "make_mcq" || action === "gist";
    const fits = actions.includes(action);
    return {
      ...actionItem(action),
      disabled: !fits || (voice && !live) || (practice && making),
      disabledReason:
        fits && voice && !live
          ? voiceReason()
          : fits && practice && making
            ? busyReason()
            : wheelReason(action),
    };
  });
}

export function FreeTalkEmith({
  host,
  place,
  chat,
  boardPick,
  onClearBoard,
  holdRef,
  live,
  onAsk,
  phrasePlaying,
  onWord,
}: {
  /** The element the circle floats over (it gets a lane of its own, `.ft-emith-lane`). */
  host: HTMLElement | null;
  place: EmithPlace;
  /** The chat's area: its lines can be selected, and their glow is drawn over it. */
  chat: HTMLElement | null;
  /** The board's selection, as FreeTalkBoard reports it. */
  boardPick: BoardPick | null;
  /** Clears the board's selection (a newer one was made in the chat). */
  onClearBoard: () => void;
  /** True while the menu is using the selection: the board keeps it if its frame loses it. */
  holdRef: MutableRefObject<boolean>;
  /** The call is on: the slices Uzywa answers aloud work. */
  live: boolean;
  /** Sends a line to Uzywa in the call, as if the learner had typed it. */
  onAsk: (text: string) => void;
  /** The word window plays a voice: the page keeps the microphone from hearing it. */
  phrasePlaying?: (playing: boolean) => void;
  /** A word from the word window goes to the learner's list. */
  onWord?: (item: LearningItem) => void;
}) {
  const lane = useRef<HTMLDivElement | null>(null);
  const orbButton = useRef<HTMLButtonElement | null>(null);
  const radial = useRef<RadialHandle | null>(null);
  const [chatPick, setChatPick] = useState<ChatPick | null>(null);
  const chatPickRef = useRef<ChatPick | null>(null);
  // Why a chat selection cannot be used (it runs over two lines).
  const [problem, setProblem] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  holdRef.current = menuOpen;
  const [ringMode, setRingMode] = useState<"main" | "language">("main");
  const explanation = useExplanationLanguage();
  // Re-draws the wheel in English when the learner says they learn through English.
  const learner = useLearnerLanguage();
  const [orb, setOrb] = useState<OrbPosition>(PLACES[place].spot);
  const [movingOrb, setMovingOrb] = useState(false);
  const [openedByKey, setOpenedByKey] = useState(false);
  const [sound, setSound] = useState(true);
  const [phrase, setPhrase] = useState<{ text: string; context: string } | null>(null);
  const clearBoard = useRef(onClearBoard);
  clearBoard.current = onClearBoard;

  useEffect(() => {
    setSound(soundOn());
    fetchEarly(getActiveLanguage());
    return installSoundUnlock();
  }, []);
  // Each place has its own spot; moving to another (a phone's sheet opening) closes the wheel.
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(() => {
    setOrb(readOrb(place, hostRef.current));
    setMenuOpen(false);
    setMovingOrb(false);
  }, [place]);
  useEffect(() => {
    if (!menuOpen) setRingMode("main");
  }, [menuOpen]);

  const keepChat = useCallback(
    (next: ChatPick | null) => {
      chatPickRef.current = next;
      setChatPick(next);
      markChat(next?.range ?? null);
      if (chat) drawSelectionFx(document, next?.range ?? null, { host: chat, tone: "reply" });
    },
    [chat],
  );
  const clearChat = useCallback(() => {
    if (!chatPickRef.current) return;
    document.getSelection()?.removeAllRanges();
    keepChat(null);
  }, [keepChat]);

  // Selecting in the chat: pen, finger and mouse as on the board (tech-select.ts), saved 120ms
  // after it stops changing, before any menu opens (a tap on the circle can clear the browser's
  // selection on a phone, so the copy must exist first). A chat selection clears the board's.
  useEffect(() => {
    const root = chat;
    if (!root) return;
    const take = (read: ChatPick) => {
      setProblem("");
      clearBoard.current();
      keepChat(read);
    };
    const stop = attachTechSelect({
      doc: document,
      layer: root,
      host: root,
      tone: "reply",
      scope: CHAT_LINE,
      toSheet: (x, y) => ({ x, y }),
      onChange: (range) => {
        if (!range) {
          if (!menuOpenRef.current) keepChat(null);
          return;
        }
        const read = readChat(root);
        if (read && !("problem" in read)) take(read);
      },
    });
    let picking = 0;
    const onSelection = () => {
      window.clearTimeout(picking);
      picking = window.setTimeout(() => {
        const read = readChat(root);
        if (read && "problem" in read) {
          if (!menuOpenRef.current) {
            keepChat(null);
            setProblem(read.problem);
          }
          return;
        }
        if (read) return take(read);
        // A tap elsewhere on the page clears it, unless the menu is using it.
        if (!menuOpenRef.current && document.getSelection()?.isCollapsed) {
          if (chatPickRef.current) keepChat(null);
          setProblem("");
        }
      }, 120);
    };
    document.addEventListener("selectionchange", onSelection);
    let redrawFrame = 0;
    const redraw = () => {
      cancelAnimationFrame(redrawFrame);
      redrawFrame = requestAnimationFrame(() =>
        drawSelectionFx(document, chatPickRef.current?.range ?? null, {
          host: root,
          tone: "reply",
        }),
      );
    };
    root.addEventListener("scroll", redraw, true);
    const resize = new ResizeObserver(redraw);
    resize.observe(root);
    return () => {
      window.clearTimeout(picking);
      cancelAnimationFrame(redrawFrame);
      resize.disconnect();
      root.removeEventListener("scroll", redraw, true);
      document.removeEventListener("selectionchange", onSelection);
      stop();
      root.querySelector("#st-fx-reply")?.remove();
      markChat(null);
    };
  }, [chat, keepChat]);

  // A newer selection on the board: the chat's goes. The board's going with nothing else selected
  // (another board on screen while the wheel was open on it) closes the wheel.
  const boardTaken = boardPick?.selection.takenAt ?? 0;
  const hadBoard = useRef(0);
  useEffect(() => {
    if (boardTaken) {
      if (chatPickRef.current && chatPickRef.current.takenAt <= boardTaken) clearChat();
      setProblem("");
    } else if (hadBoard.current && !chatPickRef.current) {
      setMenuOpen(false);
    }
    hadBoard.current = boardTaken;
  }, [boardTaken, clearChat]);

  // The newest selection is the one the circle works on.
  const boardNewer = Boolean(
    boardPick && (!chatPick || boardPick.selection.takenAt >= chatPick.takenAt),
  );
  const current: Current | null =
    boardNewer && boardPick
      ? { where: "board", pick: boardPick }
      : chatPick
        ? { where: "chat", pick: chatPick }
        : null;

  // What kind of selection it is, which part of the board it is in, and how the wheel shows it (a
  // table row by row).
  const selected = useMemo((): {
    kind: SelectionKind;
    exact: string;
    shown: string;
    section: string;
  } | null => {
    if (boardNewer && boardPick) {
      const { board, selection } = boardPick;
      if (!board.content) return null;
      const segments = guideSegmentMap(board.content);
      const pieces = selection.segIds
        .map((id) => segments.get(id))
        .filter((piece): piece is GuideSegment => Boolean(piece));
      return {
        kind: classifyBoardSelection({ exact: selection.exact, segments: pieces }),
        exact: selection.exact,
        shown: boardSource(board.content, selection, "explain")?.spoken ?? selection.exact,
        section: pieces.find((piece) => piece.section)?.section ?? "",
      };
    }
    if (!chatPick) return null;
    const { exact, line } = chatPick;
    return { kind: classifyChatSelection(exact, line.text), exact, shown: exact, section: "" };
  }, [boardNewer, boardPick, chatPick]);
  const actions = selected ? freeTalkActions(selected.kind, selected.exact) : [];

  function sourceFor(action: StudyAction): EmithSource | null {
    if (!current) return null;
    if (current.where === "chat") return chatSource(current.pick.exact, current.pick.line);
    const { board, selection } = current.pick;
    return board.content ? boardSource(board.content, selection, action) : null;
  }
  function clearAll() {
    clearChat();
    clearBoard.current();
  }

  const moveOrb = useCallback(
    (next: OrbPosition) => {
      setOrb(next);
      try {
        window.localStorage.setItem(PLACES[place].key, JSON.stringify(next));
      } catch {
        /* this visit only */
      }
    },
    [place],
  );

  // ---- flashcards and exercises, in the floating window (one Emith request each) ----
  const cardsFn = useEmithServerFn(boardMakeCards);
  const mcqFn = useEmithServerFn(boardMakeMcq);
  const [making, setMaking] = useState<PracticeAction | "gist" | null>(null);
  const [practiceView, setPracticeView] = useState<PracticeView | null>(null);
  // The window shows «فهّمني»'s answer while there is one, else the practice.
  const [explained, setExplained] = useState<ExplainView | null>(null);
  const explainFn = useEmithServerFn(boardExplain);
  // Asking again about the same words shows the same answer and takes nothing.
  const answers = useRef(new Map<string, string>());
  const practiceVersion = useRef(0);
  const lastPractice = useRef<{
    quote: string;
    context: string;
    title: string;
    cards: Partial<Record<CardStyle, StudyCard[]>>;
  } | null>(null);
  const [win, setWin] = useState<{
    at: { x: number; y: number };
    shown: boolean;
    reveal: number;
  } | null>(null);
  useEffect(
    () => () => {
      practiceVersion.current += 1;
    },
    [],
  );

  function openWindow() {
    const box = lane.current;
    const at = box ? { x: orb.x * box.clientWidth, y: orb.y * box.clientHeight } : { x: 0, y: 0 };
    setWin((open) =>
      open
        ? { ...open, at: open.shown ? open.at : at, shown: true, reveal: open.reveal + 1 }
        : { at, shown: true, reveal: 0 },
    );
  }

  function again() {
    toast.message(
      current?.where === "chat"
        ? learner.t("حدّد من المحادثة مرة ثانية.", "Select from the chat again.")
        : learner.t("حدّد جزء من اللوح مرة ثانية.", "Select part of the board again."),
    );
  }

  async function explain(retry?: ExplainView) {
    if (making) return;
    let data = retry?.data;
    if (!data) {
      const lesson = !current
        ? null
        : current.where === "chat"
          ? chatLesson(current.pick.exact, current.pick.line)
          : current.pick.board.content
            ? boardLesson(current.pick.board.content, current.pick.selection, learner.value)
            : null;
      if (!lesson) return again();
      data = { ...lesson, language: explanation.value, learner: learner.code };
    }
    const key = JSON.stringify(data);
    const known = answers.current.get(key);
    const view: ExplainView = {
      id: crypto.randomUUID(),
      status: known ? "ready" : "loading",
      text: known ?? "",
      data,
    };
    setMenuOpen(false);
    setPhrase(null);
    setExplained(view);
    openWindow();
    if (known) return;
    const version = ++practiceVersion.current;
    setMaking("gist");
    const settle = (patch: Partial<ExplainView>) => {
      if (version === practiceVersion.current)
        setExplained((open) => (open?.id === view.id ? { ...open, ...patch } : open));
    };
    try {
      const result = await explainFn({ data });
      if (result.ok) {
        answers.current.set(key, result.text);
        settle({ status: "ready", text: result.text });
      } else settle({ status: "error", text: result.message });
    } catch {
      settle({
        status: "error",
        text: learner.t("ما زبطت هالمرة. جرّب مرة ثانية.", "That didn't work. Try again."),
      });
    } finally {
      if (version === practiceVersion.current) setMaking(null);
    }
  }

  async function practice(action: PracticeAction, retry = false, wanted?: CardStyle) {
    if (making) return;
    let source = retry ? lastPractice.current : null;
    if (!source) {
      const made = sourceFor(action);
      if (!made || !current) return again();
      source = {
        quote: made.quote,
        context: made.context,
        title:
          current.where === "board"
            ? current.pick.board.title
            : learner.t("من المحادثة", "From the chat"),
        cards: {},
      };
    }
    lastPractice.current = source;
    setExplained(null);
    const made = source.cards;
    const styles = action === "make_cards" ? cardStylesFor(source.quote) : undefined;
    const style = styles ? (wanted && styles.includes(wanted) ? wanted : styles[0]) : undefined;
    const counts = () =>
      Object.fromEntries(Object.entries(made).map(([key, list]) => [key, list?.length ?? 0]));
    const base = {
      action,
      cards: [] as StudyCard[],
      questions: [],
      message: "",
      source: { title: source.title, quote: source.quote },
      style,
      styles,
    };
    if (style && made[style]) {
      setPracticeView({
        ...base,
        id: crypto.randomUUID(),
        status: "ready",
        cards: made[style]!,
        counts: counts(),
      });
      openWindow();
      return;
    }
    const version = ++practiceVersion.current;
    setMenuOpen(false);
    setPhrase(null);
    openWindow();
    setMaking(action);
    setPracticeView({ ...base, id: crypto.randomUUID(), status: "loading", counts: counts() });
    const data = {
      quote: source.quote,
      context: source.context,
      ...(style ? { style } : {}),
      learner: learner.code,
    };
    try {
      if (action === "make_cards") {
        const result = await cardsFn({ data });
        if (version !== practiceVersion.current) return;
        if (result.ok && style) made[style] = result.cards;
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", cards: result.cards, counts: counts() }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      } else {
        const result = await mcqFn({ data });
        if (version !== practiceVersion.current) return;
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", questions: result.questions }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      }
    } catch {
      if (version === practiceVersion.current)
        setPracticeView(
          (view) =>
            view && {
              ...view,
              status: "error",
              message: learner.t("ما زبطت هالمرة. جرّب مرة ثانية.", "That didn't work. Try again."),
              code: "failed",
            },
        );
    } finally {
      if (version === practiceVersion.current) setMaking(null);
    }
  }

  function ringPick(id: string) {
    if (id === "lang") return setRingMode("language");
    if (id === "lang:back") return setRingMode("main");
    const language = languageFromId(id);
    if (language) {
      explanation.setValue(language);
      setRingMode("main");
      return;
    }
    if (!current) return;
    if (id in VOICE_SLICES) {
      // Uzywa answers aloud in the call; the request shows in the chat as the learner's line.
      if (!live || !actions.includes(id as StudyAction)) return;
      const source = sourceFor(id as StudyAction);
      if (!source) return again();
      setMenuOpen(false);
      onAsk(
        circleLine(
          id as VoiceSlice,
          source.spoken,
          spokenExplanation(explanation.value),
          learner.value,
        ),
      );
      clearAll();
      return;
    }
    const action = id as StudyAction;
    if (!actions.includes(action)) return;
    if (action === "gist") return void explain();
    if (action === "make_cards" || action === "make_mcq") return void practice(action);
    if (action === "meaning") {
      const source = sourceFor("meaning");
      if (!source) return again();
      setMenuOpen(false);
      setPhrase({ text: source.quote, context: source.context });
    }
  }

  if (!host) return null;
  const orbState: OrbState = making ? "busy" : current ? "armed" : "idle";
  const where =
    current?.where === "chat"
      ? learner.t("من المحادثة", "From the chat")
      : selected?.section
        ? learner.t(
            `القسم ${selected.section.replace(/^s/, "")}`,
            `Section ${selected.section.replace(/^s/, "")}`,
          )
        : "";
  const windowTitle = explained
    ? actionItem("gist").label
    : practiceView
      ? practiceTitle(practiceView, learner.value)
      : learner.t("التدريب", "Practice");

  return createPortal(
    <div ref={lane} className="ft-emith-lane" data-place={place} dir="rtl">
      {win && (explained || practiceView) && (
        <FloatingWindow
          title={windowTitle}
          variant="practice"
          origin={win.at}
          shown={win.shown}
          revealSignal={win.reveal}
          tabLabel={
            explained
              ? learner.t("أظهر الشرح", "Show the explanation")
              : learner.t("أظهر نافذة التدريب", "Show the practice window")
          }
          onHidden={() => {
            setWin((open) => open && { ...open, shown: false });
            orbButton.current?.focus({ preventScroll: true });
          }}
        >
          {explained ? (
            <div
              key={explained.id}
              className="edith-premium ft-explain"
              dir={learner.t("rtl", "ltr")}
              aria-busy={explained.status === "loading"}
            >
              <p className="ft-explain-quote" dir="auto">
                «{explained.data.quote}»
              </p>
              {explained.status === "loading" ? (
                <p className="ft-explain-wait" role="status">
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />{" "}
                  {learner.t("يوزيوا بتكتب…", "Uzywa is writing…")}
                </p>
              ) : explained.status === "error" ? (
                <div className="ft-explain-wait" role="alert">
                  <span dir="auto">{explained.text}</span>
                  <button
                    type="button"
                    className="rita-btn rita-btn-soft rita-btn-sm"
                    onClick={() => void explain(explained)}
                  >
                    {learner.t("جرّب مرة ثانية", "Try again")}
                  </button>
                </div>
              ) : (
                <ChatText text={explained.text} />
              )}
            </div>
          ) : (
            practiceView && (
              <div className="edith-premium st-practice-window" dir={learner.t("rtl", "ltr")}>
                <p className="st-practice-window-note">{practiceNote(learner.value)}</p>
                <StudyPracticeBody
                  key={practiceView.id}
                  view={practiceView}
                  language={getActiveLanguage()}
                  call={live ? { onPlaying: (playing) => phrasePlaying?.(playing) } : undefined}
                  onRetry={() => void practice(practiceView.action, true)}
                  onSwitch={(action) => void practice(action, true)}
                  onStyle={(style) => void practice("make_cards", true, style)}
                  onClose={() => {
                    setWin(null);
                    orbButton.current?.focus({ preventScroll: true });
                  }}
                />
              </div>
            )
          )}
        </FloatingWindow>
      )}
      {win && !win.shown && (
        <WindowDots
          title={windowTitle}
          onShow={() => setWin((open) => open && { ...open, shown: true })}
          onClose={() => setWin(null)}
        />
      )}
      <FloatingOrb
        ref={orbButton}
        state={orbState}
        position={orb}
        onMove={moveOrb}
        open={menuOpen}
        onPress={(viaKey) => {
          setPhrase(null);
          setOpenedByKey(viaKey);
          setMenuOpen((open) => !open);
        }}
        onHoldStart={() => {
          setPhrase(null);
          setOpenedByKey(false);
          setMenuOpen(true);
        }}
        onHoldMove={(x, y, from) => radial.current?.hover(x, y, from)}
        onHoldEnd={(x, y, from) => radial.current?.release(x, y, from)}
        moving={movingOrb}
        onStopMoving={() => setMovingOrb(false)}
        label={
          current
            ? learner.t("شو بدك نعمل بالتحديد؟", "What should we do with the selection?")
            : learner.t(
                "إيمث: حدّد كلام من المحادثة أو من اللوح",
                "Emith: select words from the chat or the board",
              )
        }
      />
      <RadialMenu
        ref={radial}
        open={menuOpen}
        containerRef={lane}
        orbRef={orbButton}
        orbKey={`${orb.x.toFixed(3)},${orb.y.toFixed(3)},${place}`}
        items={
          ringMode === "language"
            ? languageItems(explanation.value, learner.value)
            : emithRing({ actions, live, making: Boolean(making) })
        }
        quote={selected?.shown ?? ""}
        meta={[where, selected ? kindLabel(selected.kind, learner.value) : ""]
          .filter(Boolean)
          .join(" · ")}
        hasSelection={Boolean(current) && ringMode === "main"}
        selectionHint={
          ringMode === "main"
            ? selectionHint(selected?.kind ?? null, current?.where ?? "board", learner.value)
            : undefined
        }
        hint={
          ringMode === "language"
            ? explainsInLine(explanation.value, learner.value)
            : problem ||
              learner.t(
                "حدّد كلمة أو جملة من المحادثة أو من اللوح، وبعدين اكبس على الدائرة.",
                "Select a word or sentence from the chat or the board, then tap the circle.",
              )
        }
        canReport={false}
        onLanguage={ringMode === "main" ? () => setRingMode("language") : undefined}
        busy={false}
        sound={sound}
        autoFocus={openedByKey}
        onToggleSound={() => {
          setSoundOn(!sound);
          setSound(!sound);
        }}
        onPick={ringPick}
        onReport={() => undefined}
        onClear={clearAll}
        onMoveOrb={() => {
          setMenuOpen(false);
          setMovingOrb(true);
        }}
        onPinOrb={() => moveOrb(snapToEdge(orb))}
        onResetOrb={() => moveOrb(spotIn(place, host))}
        onClose={() => setMenuOpen(false)}
      />
      {movingOrb && (
        <p role="status" className="ft-board-moving">
          {learner.t(
            "حرّك الدائرة بالأسهم، وEnter أو Esc لما تخلص.",
            "Move the circle with the arrow keys, then Enter or Esc when you're done.",
          )}
        </p>
      )}
      {phrase && (
        <PhraseDialog
          key={`${phrase.text}\n${phrase.context}`}
          phrase={phrase.text}
          context={phrase.context}
          compact
          learning={courseLanguage(getActiveLanguage())}
          onPlayingChange={phrasePlaying}
          onWord={onWord}
          onClose={() => {
            setPhrase(null);
            orbButton.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>,
    host,
  );
}
