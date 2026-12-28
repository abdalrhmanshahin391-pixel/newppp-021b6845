import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Group, Panel, Separator } from "react-resizable-panels";
import { ArrowLeft, ArrowRight, Download, Loader2, Square } from "lucide-react";
import { toast } from "@/lib/toast";
import type { StudyBridge } from "@/components/rita/RitaRealtimeV3";
import { studyGuideDownload } from "@/lib/study/study.functions";
import { studyMakeCards, studyMakeMcq } from "@/lib/study/study-practice.functions";
import { StudyPracticeBody, type PracticeView } from "./StudyPracticePanel";
import {
  cardStylesFor,
  practiceNote,
  questionForUzyra,
  practiceTitle,
  type CardStyle,
  type StudyCard,
} from "@/lib/study/study-practice";
import type { StudyLessonData } from "@/lib/study/study-types";
import { PhraseDialog } from "@/components/rita/PhraseDialog";
import { MAX_CONTEXT_CHARS } from "@/lib/study/study-resolve";
import {
  needsTranslation,
  readerPieces,
  resolveSeen,
  seenGuide,
  UNTRANSLATED,
} from "@/lib/study/seen-guide";
import { MAX_TABLE_CHARS, MAX_TABLE_PIECES } from "@/lib/study/study-limits";
import { MAX_PHRASE_CHARS } from "@/lib/rita-phrase";
import { guideSegmentMap, sectionId } from "@/lib/guides/guide-blocks";
import {
  ACTION_INFO,
  availableActions,
  classifySelection,
  type RitaAction,
  type PracticeAction,
  type StudyAction,
} from "@/lib/study/study-actions";
import { FloatingOrb, type OrbState } from "./FloatingOrb";
import { RadialMenu, type RadialHandle } from "./RadialMenu";
import { FloatingWindow, WindowDots } from "./FloatingWindow";
import { QuestionPreview } from "./QuestionPreview";
import { StudyWhiteboard } from "./StudyWhiteboard";
import type { BoardSelection } from "@/lib/study/whiteboard";
import { BRAND_NAME } from "@/lib/brand";
import {
  actionItem,
  explainsInLine,
  kindLabel,
  languageFromId,
  languageItems,
  replyActions,
  replyRingItems,
  ruleNoCards,
  ringItems,
} from "./radial-items";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { GuideFrame, type GuideFrameHandle } from "./GuideFrame";
import { SoundSwitch, useArmenianSound } from "@/components/rita-lessons/ArmenianSound";
import { DEFAULT_ORB, snapToEdge, type OrbPosition } from "./orb-position";
import { markSelection, readSelection, sectionSegIds, type PageSelection } from "./selection";
import {
  markReplySelection,
  readReplySelection,
  replyPracticeText,
  type ReplySelection,
} from "./reply-selection";
import { checkReplyQuote } from "@/lib/study/reply-quote";
import { boardMakeCards, boardMakeMcq } from "@/lib/free-talk-board.functions";
import { readStudyMemory, writeStudyMemory } from "./study-memory";
import { attachTechSelect, drawSelectionFx } from "./tech-select";
import { installSoundUnlock, menuOpenSound, setSoundOn, soundOn } from "./tech-sound";
import { useStudyRequests } from "./useStudyRequests";
import { LessonNotes, type NoteLine } from "./LessonNotes";
import { LessonPracticeBar } from "./LessonPracticeBar";
import { LearnerViewChip } from "@/components/LearnerViewBar";
import "./study-meaning.css";
import { currentSpokenLanguage, useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { PATIENCE_MS, useSiteTranslation } from "@/hooks/useSiteTranslation";
import { baseCode } from "@/lib/translate/languages";
import { hasArabic } from "@/lib/translate/units";
import { plainText } from "@/lib/guides/guide-content";
import { GuideSkeleton } from "./GuideSkeleton";
import { learnerText as lt } from "@/lib/learner-language";

/** Where the divider was left (share of the width for Uzywa and the guide), per browser. */
const SPLIT_KEY = "uzyra-study-split";

function readSplit(): { rita: number; guide: number } | undefined {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SPLIT_KEY) ?? "null") as unknown;
    if (!raw || typeof raw !== "object") return undefined;
    const { rita, guide } = raw as Record<string, unknown>;
    if (typeof rita !== "number" || typeof guide !== "number") return undefined;
    if (!(rita > 10 && guide > 10 && Math.abs(rita + guide - 100) < 1)) return undefined;
    return { rita, guide };
  } catch {
    return undefined;
  }
}

function useWide(min: number): boolean {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${min}px)`);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [min]);
  return wide;
}

/**
 * "Uzywa - interactive study": the guide on the right, Uzywa on the left (always, even in Arabic),
 * a draggable divider on wide screens and two tabs on phones. Uzywa never starts teaching on her own
 * here; the learner reads and asks.
 */
export function StudyPage({
  data,
  onReady,
}: {
  data: StudyLessonData;
  /** The guide has been drawn (the lesson intro over the page may leave now). */
  onReady?: () => void;
}) {
  const { t: tl, value: learner, code } = useLearnerLanguage();
  const readyRef = useRef(onReady);
  useEffect(() => {
    readyRef.current = onReady;
  });
  const { lesson, guide: stored, preview } = data;
  // The page in the learner's own language (lib/study/seen-guide): the first slide's texts are
  // asked for on opening, the others as soon as it shows, before the learner turns the page.
  const translated = baseCode(code) !== lesson.taught && needsTranslation(stored, code);
  const { visit, waiting, waitingMore, more } = useSiteTranslation("guide", lesson.id, {
    preview,
    enabled: translated,
  });
  const guide = useMemo(
    () => ({ ...stored, content: seenGuide(stored, code, visit) }),
    [code, stored, visit],
  );
  const [askedMore, setAskedMore] = useState(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    setAskedMore(translated && !waiting);
    if (!translated || waiting) return;
    more();
    // Past this the other slides show in English rather than as bars.
    const timer = window.setTimeout(() => setLate(true), PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, [code, more, translated, waiting]);
  const restWaiting = translated && !late && (!askedMore || waitingMore);
  const pieces = useMemo(
    () => (visit ? readerPieces(stored, code, visit) : null),
    [code, stored, visit],
  );
  const reader = useMemo(
    () => (pieces ? { ...pieces, waiting: restWaiting } : null),
    [pieces, restWaiting],
  );
  const wide = useWide(900);
  const [tab, setTab] = useState<"guide" | "rita">("guide");
  useEffect(() => {
    if (tab === "rita") setUnseen(false);
  }, [tab]);
  const frame = useRef<GuideFrameHandle | null>(null);
  const [split] = useState(readSplit);
  const [current, setCurrent] = useState("");
  const [downloading, setDownloading] = useState(false);
  const downloadFn = useServerFn(studyGuideDownload);
  // The Arabic title is for Arabic readers; everyone else reads the lesson's own.
  const title =
    (learner === "en"
      ? hasArabic(lesson.title)
        ? plainText(guide.content.title)
        : lesson.title
      : lesson.title_ar || lesson.title) || guide.title;

  // Armenian lessons: how the words are said, in Latin letters under them.
  const armenian = useArmenianSound(lesson.title);

  const sections = useMemo(
    () =>
      guide.content.sections.map((section, index) => ({
        id: sectionId(index),
        heading: section.heading,
      })),
    [guide.content],
  );

  // One object for the whole visit. There is no call on the lesson page (Dec 2026), so `send` stays
  // empty and every answer comes in writing: `post` puts it in Uzywa's column (LessonNotes).
  const bridge = useMemo<StudyBridge>(() => ({ send: null }), []);
  const [notes, setNotes] = useState<NoteLine[]>([]);
  // A phone showing the guide: Uzywa's newest answer has not been seen in her tab yet.
  const [unseen, setUnseen] = useState(false);
  const tabRef = useRef<"guide" | "rita">("guide");
  const addNote = useCallback((role: NoteLine["role"], text: string) => {
    setNotes((list) => [...list, { id: crypto.randomUUID(), role, text }]);
    if (role === "rita" && tabRef.current === "guide") setUnseen(true);
  }, []);
  bridge.post = addNote;
  // On a wide screen both sides show, so nothing is ever unseen.
  tabRef.current = wide ? "rita" : tab;
  const lastFocus = useRef("");
  const requests = useStudyRequests({ lessonId: lesson.id, preview, bridge });
  const segments = useMemo(() => guideSegmentMap(guide.content), [guide.content]);

  // The learner's selection, kept even when the browser's own selection goes away (an iPhone tap).
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const selectionRef = useRef<PageSelection | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // The ring shows the study options, or the three languages Uzywa can explain in.
  const [ringMode, setRingMode] = useState<"main" | "language">("main");
  const explanation = useExplanationLanguage();
  const [board, setBoard] = useState<{
    id: string;
    selection: BoardSelection;
    startedAt: number;
  } | null>(null);
  // The floating window: the cards and questions made from a selection, or the temporary question
  // design preview. Hidden with its X it stays alive, and the ••• at the bottom brings it back;
  // slid off the right edge, its tab brings it back. `reveal` grows to bring it back from the side.
  const [win, setWin] = useState<{
    at: { x: number; y: number };
    shown: boolean;
    content: "practice" | "preview";
    reveal: number;
  } | null>(null);
  useEffect(() => {
    if (!menuOpen) setRingMode("main");
  }, [menuOpen]);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const [orb, setOrb] = useState<OrbPosition>(() => readStudyMemory(lesson.id).orb ?? DEFAULT_ORB);
  const [movingOrb, setMovingOrb] = useState(false);
  const [phrase, setPhrase] = useState<{
    text: string;
    context: string;
  } | null>(null);
  const closePhrase = useCallback(() => {
    setPhrase(null);
    orbButton.current?.focus({ preventScroll: true });
  }, []);
  const phrasePlaying = useCallback(
    (playing: boolean) => bridge.phrasePlaying?.(playing),
    [bridge],
  );
  const work = useRef<HTMLDivElement | null>(null);
  const orbButton = useRef<HTMLButtonElement | null>(null);
  const radial = useRef<RadialHandle | null>(null);
  const [openedByKey, setOpenedByKey] = useState(false);
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(soundOn()), []);
  // Wake the sound on the first touch anywhere (and after every tab switch), before it is needed.
  useEffect(() => installSoundUnlock(), []);

  const selected = useMemo(() => {
    if (!selection) return null;
    const pieces = selection.segIds
      .map((id) => segments.get(id))
      .filter((piece): piece is NonNullable<typeof piece> => Boolean(piece));
    // A whole table counts as table cells, however many rows (the server reads it the same way).
    const kind = classifySelection(
      { exact: selection.exact, segments: pieces },
      { wholeTables: true },
    );
    const section = pieces.find((piece) => piece.section)?.section ?? "";
    return { pieces, kind, section };
  }, [segments, selection]);

  // A selection in Uzywa's own answers (the left column): its own options and its dark red. Only
  // one of the two selections lives at a time; the newest wins.
  const [replySelection, setReplySelection] = useState<ReplySelection | null>(null);
  const replySelectionRef = useRef<ReplySelection | null>(null);
  const [replyProblem, setReplyProblem] = useState("");
  const ritaBox = useRef<HTMLDivElement | null>(null);

  const keepReplySelection = useCallback((next: ReplySelection | null) => {
    replySelectionRef.current = next;
    setReplySelection(next);
    markReplySelection(next?.range ?? null);
    if (ritaBox.current)
      drawSelectionFx(document, next?.range ?? null, { host: ritaBox.current, tone: "reply" });
  }, []);

  const keepSelection = useCallback(
    (next: PageSelection | null) => {
      selectionRef.current = next;
      setSelection(next);
      markSelection(frame.current?.window() ?? null, next?.range ?? null);
      drawSelectionFx(frame.current?.document() ?? null, next?.range ?? null);
      if (next) {
        if (replySelectionRef.current) document.getSelection()?.removeAllRanges();
        keepReplySelection(null);
        setReplyProblem("");
      }
    },
    [keepReplySelection],
  );

  // Selecting in Uzywa's answers. Saved 120ms after it stops changing, before any menu opens (a tap
  // on the circle can clear the browser's selection on a phone, so the copy must exist first).
  useEffect(() => {
    const root = ritaBox.current;
    if (!root) return;
    const stop = attachTechSelect({
      doc: document,
      layer: root,
      host: root,
      tone: "reply",
      scope: "[data-reply-text]",
      toSheet: (x, y) => ({ x, y }),
      onChange: (range) => {
        if (!range) {
          if (!menuOpenRef.current) keepReplySelection(null);
          return;
        }
        const read = readReplySelection(root);
        if (read && !("problem" in read)) {
          frame.current?.document()?.getSelection()?.removeAllRanges();
          keepSelection(null);
          setReplyProblem("");
          keepReplySelection(read);
        }
      },
    });
    let redrawFrame = 0;
    const redraw = () => {
      cancelAnimationFrame(redrawFrame);
      redrawFrame = requestAnimationFrame(() =>
        drawSelectionFx(document, replySelectionRef.current?.range ?? null, {
          host: root,
          tone: "reply",
        }),
      );
    };
    root.addEventListener("scroll", redraw, true);
    const resize = new ResizeObserver(redraw);
    resize.observe(root);
    return () => {
      cancelAnimationFrame(redrawFrame);
      resize.disconnect();
      root.removeEventListener("scroll", redraw, true);
      stop();
      root.querySelector("#st-fx-reply")?.remove();
    };
  }, [keepReplySelection, keepSelection, wide]);

  useEffect(() => {
    let picking = 0;
    const onChange = () => {
      window.clearTimeout(picking);
      picking = window.setTimeout(() => {
        const root = ritaBox.current;
        if (!root) return;
        const read = readReplySelection(root);
        if (read && "problem" in read) {
          if (!menuOpenRef.current) {
            // The newest selection wins even when it is not usable: the guide's goes too.
            if (selectionRef.current) {
              frame.current?.document()?.getSelection()?.removeAllRanges();
              keepSelection(null);
            }
            keepReplySelection(null);
            setReplyProblem(read.problem);
          }
          return;
        }
        if (read) {
          // The guide's selection goes: the newest one wins.
          if (selectionRef.current) {
            frame.current?.document()?.getSelection()?.removeAllRanges();
            keepSelection(null);
          }
          setReplyProblem("");
          keepReplySelection(read);
          return;
        }
        // A tap elsewhere on this page clears it, unless the menu is using it.
        if (!menuOpenRef.current && document.getSelection()?.isCollapsed) {
          if (replySelectionRef.current) keepReplySelection(null);
          setReplyProblem("");
        }
      }, 120);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      window.clearTimeout(picking);
      document.removeEventListener("selectionchange", onChange);
      markReplySelection(null);
    };
  }, [keepReplySelection, keepSelection]);

  const moveOrb = useCallback(
    (next: OrbPosition) => {
      setOrb(next);
      writeStudyMemory(lesson.id, { orb: next });
    },
    [lesson.id],
  );

  const sendFocus = useCallback(
    (section: string) => {
      if (!section || section === lastFocus.current) return;
      lastFocus.current = section;
      const heading = sections.find((item) => item.id === section)?.heading ?? "";
      bridge.send?.("rita-study-focus", { section, text: heading });
    },
    [bridge, sections],
  );

  // The section in view becomes Uzywa's focus, and where the next visit starts.
  const onGuideLoad = useCallback(
    (doc: Document) => {
      const memory = readStudyMemory(lesson.id);
      if (memory.section) frame.current?.scrollToSection(memory.section, false);
      // Pen, finger and mouse land on this page's layer over the sheet (Safari runs no listener
      // inside the locked frame); the finished selection comes back here.
      const layer = frame.current?.layer();
      if (layer && frame.current) {
        const handle = frame.current;
        attachTechSelect({
          doc,
          layer,
          toSheet: (x, y) => handle.toSheet(x, y),
          onChange: (range) => {
            if (!range) {
              if (!menuOpenRef.current) keepSelection(null);
              return;
            }
            const next = readSelection(doc, MAX_TABLE_PIECES);
            if (!next) return;
            keepSelection(next);
            const piece = next.segIds[0] ? segments.get(next.segIds[0]) : null;
            if (piece?.section)
              bridge.send?.("rita-study-focus", {
                section: piece.section,
                text: next.exact.slice(0, 300),
              });
          },
        });
      }
      // The selection is saved 120ms after it stops changing, before any menu opens: on a phone
      // the tap on the circle can clear the browser's selection, so the copy must exist first.
      let picking = 0;
      doc.addEventListener("selectionchange", () => {
        window.clearTimeout(picking);
        picking = window.setTimeout(() => {
          const next = readSelection(doc, MAX_TABLE_PIECES);
          if (next) {
            keepSelection(next);
            const piece = next.segIds[0] ? segments.get(next.segIds[0]) : null;
            if (piece?.section)
              bridge.send?.("rita-study-focus", {
                section: piece.section,
                text: next.exact.slice(0, 300),
              });
            return;
          }
          // A tap elsewhere in the guide clears it, unless the menu is using it.
          if (!menuOpenRef.current && doc.getSelection()?.isCollapsed) keepSelection(null);
        }, 120);
      });
      // The guide is drawn and placed: one more frame, then tell the intro it may leave.
      requestAnimationFrame(() => readyRef.current?.());
    },
    [bridge, keepSelection, lesson.id, segments],
  );

  // The section in view (a third of the way down) becomes Uzywa's focus, and where the next visit
  // starts. Settles 250ms after the scrolling stops.
  const readingTimer = useRef(0);
  const onGuideScroll = useCallback(
    (readingY: number) => {
      window.clearTimeout(readingTimer.current);
      readingTimer.current = window.setTimeout(() => {
        const doc = frame.current?.document();
        if (!doc) return;
        let seen = "";
        for (const element of doc.querySelectorAll<HTMLElement>("[data-section]")) {
          // Parts on other pages of the guide are hidden (no box): they are not in view.
          if (!element.getClientRects().length) continue;
          if (element.getBoundingClientRect().top <= readingY) seen = element.dataset.section ?? "";
        }
        const section = seen || sections[0]?.id || "";
        setCurrent(section);
        if (!preview) writeStudyMemory(lesson.id, { section });
        sendFocus(section);
      }, 250);
    },
    [lesson.id, preview, sections, sendFocus],
  );

  // The words on the page changed under the selection's boxes: draw them where it is now.
  const onGuidePatched = useCallback(() => {
    const range = selectionRef.current?.range ?? null;
    markSelection(frame.current?.window() ?? null, range);
    drawSelectionFx(frame.current?.document() ?? null, range);
  }, []);

  const actions: StudyAction[] = selected
    ? availableActions(selected.kind).filter(
        (action) =>
          // No call on the lesson page (Dec 2026): nothing that needs the learner's voice.
          !ACTION_INFO[action].voiceOnly &&
          (action !== "meaning" ||
            (Boolean(selection && /[A-Za-zÀ-ÿ]/.test(selection.exact)) &&
              (selection?.exact.length ?? 0) <= MAX_PHRASE_CHARS &&
              selected.kind !== "table_cells")),
      )
    : [];
  // The section's summary works from any selection inside a section, even a too big one: lost in
  // a section, the learner selects anything in it and gets the whole section in a few lines.
  if (selected?.section && selected.kind !== "non_text") actions.push("summarize_section");
  // Generated practice stays in this lesson visit; retry uses the original selection.
  const makeCardsFn = useEmithServerFn(studyMakeCards);
  const makeMcqFn = useEmithServerFn(studyMakeMcq);
  // A part of Uzywa's own answer (the left column) goes to the same practice as the free
  // conversation's chat: its words and the answer around them (Dec 2026).
  const replyCardsFn = useEmithServerFn(boardMakeCards);
  const replyMcqFn = useEmithServerFn(boardMakeMcq);
  const [making, setMaking] = useState<PracticeAction | null>(null);
  const [practiceView, setPracticeView] = useState<PracticeView | null>(null);
  const practiceBusy = useRef(false);
  const practiceVersion = useRef(0);
  const lastPractice = useRef<{
    action: PracticeAction;
    selection: { segIds: string[]; exact: string; parts?: string[] };
    /** Set when the selection is in Uzywa's answer: what the practice is made from. */
    reply?: { quote: string; context: string };
    /** The cards already made for this selection, per style: switching back is instant. */
    cards?: Partial<Record<CardStyle, StudyCard[]>>;
  } | null>(null);
  useEffect(
    () => () => {
      practiceVersion.current += 1;
    },
    [],
  );

  /**
   * A selection in Uzywa's answer as practice: its words (a table's rows one per line) and the
   * answer around them.
   */
  function replyPracticeSource(
    reply: ReplySelection,
  ): { quote: string; context: string } | undefined {
    const checked = checkReplyQuote(reply.exact, reply.reply, MAX_TABLE_CHARS, learner);
    if (!checked.ok) {
      toast.message(checked.message);
      return undefined;
    }
    const head = `From ${BRAND_NAME}'s written answer in the lesson «${title}» (the learner selected part of it):\n`;
    return {
      quote: replyPracticeText(reply).slice(0, 1600),
      context: (head + checked.context).slice(0, MAX_CONTEXT_CHARS),
    };
  }

  async function practice(action: PracticeAction, retry = false, wanted?: CardStyle) {
    if (practiceBusy.current) return;
    const replySel = retry ? null : selectionRef.current ? null : replySelectionRef.current;
    const reply = retry
      ? lastPractice.current?.reply
      : replySel
        ? replyPracticeSource(replySel)
        : undefined;
    if (replySel && !reply) return;
    const sel: { segIds: string[]; exact: string; parts?: string[] } | null | undefined = retry
      ? lastPractice.current?.selection
      : reply
        ? { segIds: [], exact: reply.quote }
        : selectionRef.current;
    if (!sel || (!reply && !sel.segIds.length)) return;
    if (!retry && !reply && !actions.includes(action)) {
      if (
        action === "make_cards" &&
        (selected?.kind === "rule" || selected?.kind === "arabic_only")
      )
        toast.message(ruleNoCards());
      return;
    }
    const saved = {
      segIds: [...sel.segIds],
      exact: sel.exact,
      parts: sel.parts ? [...sel.parts] : undefined,
    };
    // The same selection keeps the cards it already has; a new one starts empty.
    const made = retry ? (lastPractice.current?.cards ?? {}) : {};
    lastPractice.current = { action, selection: saved, reply, cards: made };
    const styles = action === "make_cards" ? cardStylesFor(saved.exact) : undefined;
    const style = styles ? (wanted && styles.includes(wanted) ? wanted : styles[0]) : undefined;
    const counts = () =>
      Object.fromEntries(Object.entries(made).map(([key, list]) => [key, list?.length ?? 0]));
    if (style && made[style]) {
      setPracticeView({
        id: crypto.randomUUID(),
        action,
        status: "ready",
        cards: made[style]!,
        questions: [],
        message: "",
        source: { title, quote: saved.exact },
        style,
        styles,
        counts: counts(),
      });
      openWindow("practice");
      return;
    }
    practiceBusy.current = true;
    const version = ++practiceVersion.current;
    const requestId = crypto.randomUUID();
    setMenuOpen(false);
    setPhrase(null);
    requests.stop();
    openWindow("practice");
    setMaking(action);
    setPracticeView({
      id: requestId,
      action,
      status: "loading",
      cards: [],
      questions: [],
      message: "",
      source: { title, quote: saved.exact },
      style,
      styles,
      counts: counts(),
    });
    const input = {
      data: {
        lessonId: lesson.id,
        preview,
        requestId,
        selection: saved,
        ...(style ? { style } : {}),
        learner: currentSpokenLanguage(),
      },
    };
    const replyInput = reply
      ? {
          data: {
            quote: reply.quote,
            context: reply.context,
            ...(style ? { style } : {}),
            learner: currentSpokenLanguage(),
          },
        }
      : null;
    try {
      if (action === "make_cards") {
        const result = replyInput ? await replyCardsFn(replyInput) : await makeCardsFn(input);
        if (version !== practiceVersion.current) return;
        if (!result.ok) {
          setPracticeView(
            (view) =>
              view && { ...view, status: "error", message: result.message, code: result.code },
          );
          return;
        }
        if (style) made[style] = result.cards;
        setPracticeView(
          (view) => view && { ...view, status: "ready", cards: result.cards, counts: counts() },
        );
      } else {
        const result = replyInput ? await replyMcqFn(replyInput) : await makeMcqFn(input);
        if (version !== practiceVersion.current) return;
        if (!result.ok) {
          setPracticeView(
            (view) =>
              view && { ...view, status: "error", message: result.message, code: result.code },
          );
          return;
        }
        setPracticeView(
          (view) => view && { ...view, status: "ready", questions: result.questions },
        );
      }
    } catch {
      if (version === practiceVersion.current)
        setPracticeView(
          (view) =>
            view && {
              ...view,
              status: "error",
              message: lt(
                "ما زبطت هالمرة. جرّب مرة ثانية.",
                "That didn't work this time. Try again.",
              ),
              code: "failed",
            },
        );
    } finally {
      if (version === practiceVersion.current) {
        practiceBusy.current = false;
        setMaking(null);
      }
    }
  }

  /**
   * Opens the floating window with this content, growing out of the circle. If it is already open
   * with it, it is shown again (and comes back if it was slid to the side).
   */
  function openWindow(content: "practice" | "preview") {
    const box = work.current;
    const at = box ? { x: orb.x * box.clientWidth, y: orb.y * box.clientHeight } : { x: 0, y: 0 };
    setWin((current) =>
      current && current.content === content
        ? {
            ...current,
            at: current.shown ? current.at : at,
            shown: true,
            reveal: current.reveal + 1,
          }
        : { at, shown: true, content, reveal: 0 },
    );
  }

  function ringPick(id: string) {
    if (id === "window-demo") {
      setMenuOpen(false);
      openWindow("preview");
      return;
    }
    if (id === "lang") return setRingMode("language");
    if (id === "lang:back") return setRingMode("main");
    const reply = selectionRef.current ? null : replySelectionRef.current;
    if (id === "explain_reply" || (reply && (id === "gist" || id === "each_word"))) {
      if (!reply) return;
      if (id !== "explain_reply" && !replyActions(reply.exact).includes(id as StudyAction)) return;
      setMenuOpen(false);
      void requests.runReply(reply, id as "explain_reply" | "gist" | "each_word").then((ok) => {
        if (!ok) return;
        document.getSelection()?.removeAllRanges();
        keepReplySelection(null);
      });
      return;
    }
    if (reply && (id === "make_cards" || id === "make_mcq")) {
      if (!replyActions(reply.exact).includes(id)) return;
      void practice(id);
      return;
    }
    if (reply && id === "meaning") {
      if (!replyActions(reply.exact).includes("meaning")) return;
      const checked = checkReplyQuote(reply.exact, reply.reply, undefined, learner);
      if (!checked.ok) return void toast.message(checked.message);
      requests.stop();
      setPhrase({ text: reply.exact, context: checked.context.slice(0, MAX_CONTEXT_CHARS) });
      setMenuOpen(false);
      return;
    }
    const language = languageFromId(id);
    if (language) {
      explanation.setValue(language);
      setRingMode("main");
      return;
    }
    void pick(id as StudyAction);
  }

  async function pick(action: StudyAction) {
    if (action === "make_cards" || action === "make_mcq") return void practice(action);
    const sel = selectionRef.current;
    if (action === "explain" && sel) {
      if (!actions.includes("explain")) return;
      requests.stop();
      setPhrase(null);
      setMenuOpen(false);
      menuOpenSound();
      setBoard({
        id: crypto.randomUUID(),
        startedAt: performance.now(),
        selection: { exact: sel.exact, parts: sel.parts, segIds: sel.segIds },
      });

      return;
    }
    if (action === "meaning") {
      if (!sel || !actions.includes("meaning")) return;
      const resolved = resolveSeen(
        [guide.content, seenGuide(stored, code, UNTRANSLATED)],
        sel,
        "meaning",
      );
      if (!resolved.ok) {
        toast.message(
          lt(
            "حدّد كلمة أو عبارة قصيرة من الدرس مرة ثانية.",
            "Select a word or short phrase from the lesson again.",
          ),
        );
        return;
      }
      requests.stop();
      setPhrase({
        text: resolved.quote,
        context: resolved.context,
      });
      setMenuOpen(false);
      return;
    }
    if (action === "report") return;
    const target =
      action === "summarize_section"
        ? {
            segIds: sectionSegIds(
              frame.current?.document() ?? null,
              selected?.section || current || sections[0]?.id || "",
            ),
            exact: "",
          }
        : sel
          ? { segIds: sel.segIds, exact: sel.exact, parts: sel.parts }
          : null;
    if (!target || !target.segIds.length) return;
    setPhrase(null);
    setMenuOpen(false);
    // On a phone the guide stays in view; a bar over it says Uzywa is writing, then opens her answer.
    await requests.run(action as RitaAction, target);
  }

  async function report(note: string) {
    const sel = selectionRef.current;
    if (!sel) return;
    const ok = await requests.report(
      { segIds: sel.segIds, exact: sel.exact, parts: sel.parts },
      note,
    );
    if (ok) setMenuOpen(false);
  }

  const orbState: OrbState =
    requests.busy || making ? "busy" : selection || replySelection ? "armed" : "idle";
  const sectionLabel = (() => {
    const id = selected?.section || current || sections[0]?.id || "";
    const index = sections.findIndex((item) => item.id === id);
    return index >= 0 ? tl(`القسم ${index + 1}`, `Section ${index + 1}`) : "";
  })();

  const live = requests.active;
  const liveState =
    live && (live.state === "resolving" || live.state === "sent" || live.state === "started");
  const status = live && (liveState || live.state === "failed") && (
    <div
      role="status"
      className={`rounded-2xl border px-3 py-2.5 text-[14px] ${
        live.state === "failed"
          ? "border-[#f3c4c4] bg-[#fdf1f1] text-[#8c1a31]"
          : "border-[var(--pp-line)] bg-[var(--pp-grey)] text-[var(--pp-ink)]"
      }`}
    >
      <div className="flex items-center gap-2">
        {liveState && <Loader2 size={15} className="shrink-0 animate-spin" aria-hidden="true" />}
        <p className="min-w-0 flex-1">
          {live.state === "failed"
            ? live.message
            : `${actionItem(live.action, learner).label}: «${live.quote.slice(0, 60)}»`}
        </p>
        {liveState && (
          <button
            type="button"
            onClick={requests.stop}
            className="rita-btn rita-btn-soft rita-btn-sm gap-1 !h-8"
          >
            <Square size={12} fill="currentColor" aria-hidden="true" /> {tl("وقّف", "Stop")}
          </button>
        )}
        {live.state === "failed" && (
          <button
            type="button"
            className="rita-btn rita-btn-soft rita-btn-sm"
            onClick={() => ringPick(live.action)}
          >
            {tl("جرّب مرة ثانية", "Try again")}
          </button>
        )}
      </div>
    </div>
  );

  async function download() {
    setDownloading(true);
    try {
      const { url } = await downloadFn({ data: { lessonId: lesson.id, preview } });
      window.location.assign(url);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : lt("ما قدرت أفتح الملف.", "I couldn't open the file."),
      );
    } finally {
      setDownloading(false);
    }
  }

  const windowTitle =
    win?.content === "practice" && practiceView ? practiceTitle(practiceView, learner) : BRAND_NAME;

  const guidePane = (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f4f8]" dir={tl("rtl", "ltr")}>
      {/* Reading is not finishing: the lesson counts once its own exercises are solved. */}
      <LessonPracticeBar lessonId={lesson.id} preview={preview} />
      <div className="relative min-h-0 flex-1">
        {waiting ? (
          <GuideSkeleton />
        ) : (
          <GuideFrame
            ref={frame}
            content={guide.content}
            title={title}
            sound={lesson.language === "hy" && armenian.on}
            reader={reader}
            page={`${lesson.id} ${code}`}
            hold={selection?.range}
            onPatched={onGuidePatched}
            onLoad={onGuideLoad}
            onScroll={onGuideScroll}
          />
        )}
        {/* A phone showing the guide: Uzywa is writing an answer, or has written one. */}
        {!wide && tab === "guide" && ((live && liveState) || unseen) && (
          <div className="st-notes-bar" role="status">
            {live && liveState ? (
              <>
                <Loader2 size={15} className="shrink-0 animate-spin" aria-hidden="true" />
                <p className="min-w-0 flex-1 truncate">
                  {tl(
                    `يوزيوا بتكتب… «${live.quote.slice(0, 40)}»`,
                    `Uzywa is writing… "${live.quote.slice(0, 40)}"`,
                  )}
                </p>
              </>
            ) : (
              <p className="min-w-0 flex-1 truncate">{tl("يوزيوا جاوبت", "Uzywa answered")}</p>
            )}
            <button type="button" onClick={() => setTab("rita")}>
              {tl("افتح", "Open")}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const ritaPane = (
    <div
      ref={ritaBox}
      className="st-reply-pane relative flex h-full min-h-0 flex-col bg-white"
      dir={tl("rtl", "ltr")}
    >
      <LessonNotes
        lessonId={lesson.id}
        preview={preview}
        lessonTitle={title}
        lines={notes}
        onLine={addNote}
        status={status}
        onPhrase={(text) => setPhrase({ text, context: "" })}
      />
    </div>
  );

  return (
    <div
      className="edith-premium flex h-[100dvh] flex-col bg-white text-[var(--pp-ink)]"
      dir={tl("rtl", "ltr")}
    >
      <header className="st-top">
        <Link
          to="/rita-lessons"
          className="st-top-btn"
          aria-label={tl("رجوع للدروس", "Back to lessons")}
        >
          {learner === "en" ? (
            <ArrowLeft size={15} aria-hidden="true" />
          ) : (
            <ArrowRight size={15} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{tl("الدروس", "Lessons")}</span>
        </Link>
        <h1 className="sr-only">{title}</h1>
        {preview && (
          <p className="sr-only">
            {tl("معاينة أدمن، لا يتم حفظ التقدم.", "Admin preview, progress is not saved.")}
          </p>
        )}
        <div className="flex-1" />
        <LearnerViewChip />
        {lesson.language === "hy" && (
          <SoundSwitch
            on={armenian.on}
            onToggle={armenian.toggle}
            label={tl("اللفظ", "Sound")}
            hint={tl("الكلمات بحروف لاتينية", "The words in Latin letters")}
          />
        )}
        {practiceView && (
          <button
            type="button"
            className="st-top-btn is-soft !h-11"
            onClick={() => openWindow("practice")}
          >
            {making
              ? tl("جاري تجهيز التدريب…", "Making the practice…")
              : tl("آخر تدريب", "Last practice")}
          </button>
        )}
        {/* The file is the page in Arabic: not for a learner who reads another language. */}
        {guide.allow_download && (code === "ar" || code === "en") && (
          <button
            type="button"
            onClick={() => void download()}
            disabled={downloading}
            className="st-top-btn is-soft"
          >
            {downloading ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={14} aria-hidden="true" />
            )}
            PDF
          </button>
        )}
      </header>

      {/* The circle lives over both sides, so it can sit wherever the learner likes. */}
      <div ref={work} className="st-work relative flex min-h-0 flex-1 flex-col">
        {wide ? (
          // Uzywa is always on the left and the guide on the right: the group is laid out left to right.
          <Group
            orientation="horizontal"
            dir="ltr"
            className="st-split min-h-0 flex-1"
            defaultLayout={split}
            resizeTargetMinimumSize={{ coarse: 40, fine: 16 }}
            onLayoutChanged={(layout) => {
              try {
                window.localStorage.setItem(SPLIT_KEY, JSON.stringify(layout));
              } catch {
                /* storage can be blocked; the divider still works */
              }
            }}
          >
            <Panel id="rita" defaultSize="50" minSize={320}>
              {ritaPane}
            </Panel>
            <Separator
              className="st-divider"
              aria-label={tl("غيّر عرض الملف ويوزيوا", "Resize the lesson and Uzywa")}
            >
              <span className="st-grip" aria-hidden="true" />
            </Separator>
            <Panel id="guide" defaultSize="50" minSize={320}>
              {guidePane}
            </Panel>
          </Group>
        ) : (
          <>
            <div
              role="tablist"
              aria-label={tl("الدرس ويوزيوا", "Lesson and Uzywa")}
              className="flex border-b border-[var(--pp-line)]"
            >
              {(
                [
                  ["guide", tl("الدرس", "Lesson")],
                  ["rita", unseen ? tl("يوزيوا · جديد", "Uzywa · new") : tl("يوزيوا", "Uzywa")],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`h-11 flex-1 text-[15px] font-semibold ${
                    tab === value
                      ? "border-b-2 border-[var(--pp-accent)] text-[var(--pp-ink)]"
                      : "text-[var(--pp-muted)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {/* Both stay mounted so the call keeps going and the reading place is kept. */}
            <div className={`min-h-0 flex-1 ${tab === "guide" ? "" : "hidden"}`}>{guidePane}</div>
            <div className={`min-h-0 flex-1 ${tab === "rita" ? "" : "hidden"}`}>{ritaPane}</div>
          </>
        )}
        {board && (
          <StudyWhiteboard
            key={board.id}
            lessonId={lesson.id}
            preview={preview}
            startedAt={board.startedAt}
            selection={board.selection}
            language={explanation.value}
            learner={code}
            shown
            onVoiceGuard={phrasePlaying}
            onClose={() => {
              frame.current?.document()?.getSelection()?.removeAllRanges();
              keepSelection(null);
              setBoard(null);
              requestAnimationFrame(() => orbButton.current?.focus({ preventScroll: true }));
            }}
          />
        )}
        {win && (
          <FloatingWindow
            key={win.content}
            title={windowTitle}
            variant={win.content === "practice" ? "practice" : "questions"}
            origin={win.at}
            shown={win.shown}
            revealSignal={win.reveal}
            tabLabel={
              win.content === "practice"
                ? tl("أظهر نافذة التدريب", "Show the practice window")
                : tl("أظهر النافذة", "Show the window")
            }
            onHidden={() => {
              setWin((current) => current && { ...current, shown: false });
              orbButton.current?.focus({ preventScroll: true });
            }}
          >
            {win.content === "practice" && practiceView ? (
              <div className="edith-premium st-practice-window" dir={tl("rtl", "ltr")}>
                <p className="st-practice-window-note">{practiceNote(learner)}</p>
                <StudyPracticeBody
                  key={practiceView.id}
                  view={practiceView}
                  language={lesson.language}
                  onRetry={() => {
                    if (lastPractice.current) void practice(lastPractice.current.action, true);
                  }}
                  onSwitch={(action) => void practice(action, true)}
                  onStyle={(style) => void practice("make_cards", true, style)}
                  onExplain={(question, chosen) => {
                    // Uzywa explains it in writing in her column.
                    if (!wide) setTab("rita");
                    void requests.runReply(questionForUzyra(question, chosen, code));
                  }}
                  onClose={() => {
                    setWin(null);
                    orbButton.current?.focus({ preventScroll: true });
                  }}
                />
              </div>
            ) : (
              <QuestionPreview />
            )}
          </FloatingWindow>
        )}
        {win && !win.shown && (
          <WindowDots
            title={windowTitle}
            onShow={() => setWin((current) => current && { ...current, shown: true })}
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
            replySelection
              ? tl("اشرحلي هاد الجزء من رد يوزيوا", "Explain this part of Uzywa's answer")
              : selection
                ? tl("شو بدك نعمل بالتحديد؟", "What should we do with the selection?")
                : tl("حدّد جزء من الدرس", "Select part of the lesson")
          }
          tone={replySelection && !selection ? "reply" : undefined}
        />
        <RadialMenu
          ref={radial}
          open={menuOpen}
          containerRef={work}
          orbRef={orbButton}
          orbKey={`${orb.x.toFixed(3)},${orb.y.toFixed(3)},${wide ? "w" : "n"},${tab}`}
          items={
            ringMode === "language"
              ? languageItems(explanation.value, code)
              : replySelection
                ? replyRingItems(replySelection.exact, learner).map((item) =>
                    making && (item.id === "make_cards" || item.id === "make_mcq")
                      ? {
                          ...item,
                          disabled: true,
                          disabledReason: tl(
                            "استنّى لحد ما يخلص تجهيز التدريب الحالي",
                            "Wait until the current practice is ready",
                          ),
                        }
                      : item,
                  )
                : ringItems({ actions, kind: selected?.kind, learner }).map((item) =>
                    making && (item.id === "make_cards" || item.id === "make_mcq")
                      ? {
                          ...item,
                          disabled: true,
                          disabledReason: tl(
                            "استنّى لحد ما يخلص تجهيز التدريب الحالي",
                            "Wait until the current practice is ready",
                          ),
                        }
                      : item.id === "explain"
                        ? { ...item, label: tl("شرح بالسبورة", "Explain on the board") }
                        : item,
                  )
          }
          quote={replySelection?.exact ?? selection?.exact ?? ""}
          meta={
            replySelection
              ? tl("من جواب يوزيوا", "From Uzywa's answer")
              : [sectionLabel, selected?.kind ? kindLabel(selected.kind, learner) : ""]
                  .filter(Boolean)
                  .join(" · ")
          }
          hasSelection={Boolean(selection || replySelection) && ringMode === "main"}
          selectionHint={
            ringMode !== "main" || replySelection || !selected
              ? undefined
              : selected.kind === "word"
                ? tl(
                    "لـ«كلمة كلمة»، حدّد الجملة كلها.",
                    "For word by word, select the whole sentence.",
                  )
                : selected.kind === "sentence"
                  ? tl(
                      "للمعنى والنطق، حدّد كلمة أو عبارة قصيرة داخل الجملة.",
                      "For the meaning and how to say it, select a word or short phrase in the sentence.",
                    )
                  : selected.kind === "phrase"
                    ? undefined
                    : tl(
                        "مش فاهم القسم كله؟ جرّب «لخّص القسم».",
                        'Lost in the whole section? Try "Summarize the section".',
                      )
          }
          tone={replySelection && ringMode === "main" ? "reply" : undefined}
          hint={
            ringMode === "language"
              ? explainsInLine(explanation.value, code)
              : replyProblem ||
                tl(
                  "حدّد كلمة أو جملة من الدرس، وبعدين اكبس على الدائرة.",
                  "Select a word or sentence in the lesson, then press the circle.",
                )
          }
          canReport={!replySelection && actions.includes("report")}
          onLanguage={ringMode === "main" ? () => setRingMode("language") : undefined}
          busy={false}
          sound={sound}
          autoFocus={openedByKey}
          onToggleSound={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
          onPick={ringPick}
          onReport={(note) => void report(note)}
          onClear={() => {
            frame.current?.document()?.getSelection()?.removeAllRanges();
            keepSelection(null);
            document.getSelection()?.removeAllRanges();
            keepReplySelection(null);
          }}
          onMoveOrb={() => {
            setMenuOpen(false);
            setMovingOrb(true);
          }}
          onPinOrb={() => moveOrb(snapToEdge(orb))}
          onResetOrb={() => moveOrb(DEFAULT_ORB)}
          onClose={() => setMenuOpen(false)}
        />
        {movingOrb && (
          <p
            role="status"
            className="absolute inset-x-3 top-3 z-30 rounded-xl bg-[var(--pp-ink)] px-3 py-2 text-center text-[13px] text-white"
          >
            {tl(
              "حرّك الدائرة بالأسهم (Shift أسرع)، وEnter أو Esc لما تخلص.",
              "Move the circle with the arrow keys (Shift is faster), then Enter or Esc when done.",
            )}
          </p>
        )}
        {phrase && (
          <PhraseDialog
            key={`${phrase.text}\n${phrase.context}`}
            phrase={phrase.text}
            context={phrase.context}
            compact
            learning={lesson.language}
            onPlayingChange={phrasePlaying}
            onClose={closePhrase}
          />
        )}
      </div>
    </div>
  );
}
