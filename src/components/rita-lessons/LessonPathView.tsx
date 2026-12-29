import "./lesson-path.css";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ContentRequest } from "./admin/PathContentPanel";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { useSiteTranslation } from "@/hooks/useSiteTranslation";
import { pathTitleFor, pathTitleIn, titleNeedsTranslation } from "@/lib/path-titles-en";
import { MAX_TITLES } from "@/lib/translate/units";
import { toast } from "@/lib/toast";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  BookOpenText,
  Check,
  ChevronDown,
  Clapperboard,
  Dumbbell,
  ListChecks,
  Flag,
  FileText,
  FolderOpen,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Shuffle,
  Sparkles,
  Trophy,
  Trash2,
  WholeWord,
  X,
} from "lucide-react";
import {
  adminSetLessonStatus,
  getLessonPreview,
  type LessonPreview,
  type PathLesson,
  type ReviewSuggestion,
} from "@/lib/rita-curriculum.functions";
import {
  exerciseCount,
  exerciseMode,
  type ExerciseMode,
  pathItemTitle,
  mergePath,
  swapRefs,
  type PathItem,
  type PathItemKind,
  type PathRef,
} from "@/lib/rita-path-layout";
import {
  adminAddPathItem,
  adminDeletePathItem,
  adminRenamePathItem,
  adminSavePathLayout,
} from "@/lib/rita-path-items.functions";
import {
  celebratedKey,
  frontierUnit,
  pageCount,
  pageOfUnit,
  pageOpen,
  pageSpan,
  reachedUnit,
  unitDone,
  unitOpen,
  unitsOf,
  visiblePages,
  type PathUnit,
  type UnitStop,
} from "@/lib/rita-path-units";
import {
  confirmSound,
  installSoundUnlock,
  menuCloseSound,
  menuOpenSound,
  optionNote,
} from "@/components/rita-study/tech-sound";
import { LanguageFlag } from "@/components/language/LanguageFlag";
import { useDismiss } from "@/components/header/useDismiss";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import {
  canOpenLevel,
  levelRank,
  CEFR,
  levelPageRows,
  nextLevel,
  normalizeLevel,
  shownLevel,
  startLevelKey,
  statesFrom,
  type Level,
  type LevelCount,
  type LevelRow,
  type ViewState,
} from "@/lib/rita-path-levels";
import { isTrackedWords, wordsChain, wordsReach, wordsStates } from "@/lib/rita-path-chains";
import { PathBuddy, PathStopArt } from "./PathStopArt";
import { stopMood } from "@/lib/rita-path-art";
import { PathStopSheet } from "./PathStopSheet";
import { useOffscreenStill } from "./useOffscreenStill";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { learnerText as lt } from "@/lib/learner-language";
import { wakeAudio } from "@/lib/voice/audio";
import { useServiceOpen } from "@/components/plan/ServiceLock";

const PathContentPanel = lazy(() => import("./admin/PathContentPanel"));

// Horizontal offsets that make the path zig-zag, as in the lesson map design.
const ZIGZAG = [0, 64, 90, 64, 0, -64, -90, -64];
/** Height of one stop on the road; editing leaves a gap between stops for the + buttons. */
const ROW = 196;
const ROW_EDITING = 276;
/** How tall a stop's content is (picture, two title lines, the small line). */
const STOP_HEIGHT = 184;
const WIDTH = 360;
const NODE = 88;
/** From the top of a stop to the top of its picture (room for the "you are here" tag). */
const NODE_TOP = 16;
/**
 * Height of a level's banner row, and of the «coming soon» row after the last level. The card is at
 * most 12 + 96px tall (its small line stops at two lines), and the first stop's «إنت هون» tag rises
 * 14px above the row's end, so this leaves about 26px of air between them.
 */
const BANNER_ROW = 148;
/** A unit's heading on the road (each unit of a page starts with one). */
const UNIT_ROW = 128;
/** The closed (or newly opened) next unit at the end of the road. */
const GATE_ROW = 232;
/** Faint line drawings beside the road: only decoration, nothing about the learner. */
const PATH_ART = ["story-arch", "paper-plane"] as const;
const FREE_ORDER_KEY = "ritaFreeOrder";
const HOLD_MS = 300;

type Look = "study" | "classic" | PathItemKind | ExerciseMode;

/** Each kind of stop has its own colour, word and picture, used everywhere on the path. */
const LOOK: Record<
  Look,
  { color: string; soft: string; word: string; en: string; Icon: typeof FileText }
> = {
  study: {
    color: "#16a34a",
    soft: "#e9f8ef",
    word: "PDF + صوت",
    en: "PDF + voice",
    Icon: FileText,
  },
  classic: { color: "#2b6df0", soft: "#e7eefd", word: "محادثة", en: "Talk", Icon: MessageCircle },
  exercises: { color: "#f08a24", soft: "#fff1e2", word: "تمارين", en: "Practice", Icon: Dumbbell },
  quiz: { color: "#0e8fb0", soft: "#e3f5fa", word: "أسئلة", en: "Questions", Icon: ListChecks },
  clips: {
    color: "#d6336c",
    soft: "#fde8ef",
    word: "أفلام وGIF",
    en: "Films & GIFs",
    Icon: Clapperboard,
  },
  words: { color: "#b45309", soft: "#fff4e0", word: "كلمات", en: "Words", Icon: WholeWord },
  resources: { color: "#7c5cff", soft: "#f0ecff", word: "ملفات", en: "Files", Icon: FolderOpen },
  finish: { color: "#121117", soft: "#f4f4f8", word: "النهاية", en: "Finish", Icon: Flag },
  unit: { color: "#121117", soft: "#f4f4f8", word: "وحدة", en: "Unit", Icon: Bookmark },
};

/** A stop's word in the learner's language. */
const wordOf = (look: { word: string; en: string }) => lt(look.word, look.en);

/** Arrows that point the way on: left in Arabic, right in English. */
function ForwardArrow({ size }: { size: number }) {
  return lt("rtl", "ltr") === "rtl" ? (
    <ArrowLeft size={size} aria-hidden="true" />
  ) : (
    <ArrowRight size={size} aria-hidden="true" />
  );
}

type Node = { type: "lesson"; lesson: PathLesson } | { type: "item"; item: PathItem };
/** An admin's unit marker: the learner sees it as its unit's heading, never as a stop. */
const isMarker = (node: Node) => node.type === "item" && node.item.kind === "unit";

const idOf = (node: Node) => (node.type === "lesson" ? node.lesson.id : node.item.id);
const refOf = (node: Node): PathRef => ({ type: node.type, id: idOf(node) });
const lookOf = (node: Node): Look =>
  node.type === "item"
    ? (exerciseMode(node.item) ?? node.item.kind)
    : node.lesson.experience === "study"
      ? "study"
      : "classic";

/** The stops an admin can add, each with its own look. */
type NewStop = "unit" | "quiz" | "clips" | "words" | "resources" | "finish";
const NEW_STOPS: NewStop[] = ["unit", "quiz", "clips", "words", "resources", "finish"];
const NEW_STOP_TITLE: Record<"quiz" | "clips" | "words" | "resources", string> = {
  quiz: "أسئلة",
  clips: "أفلام وGIF",
  words: "كلمات",
  resources: "Resources",
};

/** The language being learned and the level the learner is at; a tap switches the language. */
function PathLanguage({ level }: { level: Level }) {
  const { language, languages, pending, setLanguage } = useLearningLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root);
  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        className="lp-lang"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={lt(
          `لغة التعلّم: ${language?.name_ar ?? ""} · المستوى ${level}. غيّر اللغة`,
          `Learning: ${language?.name_en ?? ""} · level ${level}. Change the language`,
        )}
        onClick={() => setOpen((value) => !value)}
      >
        {language && <LanguageFlag language={language} size={26} />}
        <span dir="ltr">
          {language?.name_native ?? "…"} · {level}
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="lp-lang-menu" role="menu">
          {languages.map((item) => {
            const on = item.code === language?.code;
            return (
              <button
                key={item.code}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                disabled={pending !== null}
                onClick={async () => {
                  if (!on && !(await setLanguage(item.code))) return;
                  close();
                }}
              >
                <LanguageFlag language={item} size={24} />
                <span className="min-w-0 flex-1 truncate">{item.name_ar}</span>
                <span className="lp-lang-native" dir="ltr">
                  {item.name_native}
                </span>
                {pending === item.code ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : on ? (
                  <Check size={15} />
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * The lesson map: a zig-zag road of illustrated stops (`rita-path-art.ts` draws them). Lessons (a
 * green PDF + voice lesson or a blue conversation) and the stops an admin adds between them (orange
 * exercises, purple files). An
 * admin can switch to editing: hold a stop and drop it on another to swap them, or press a + on
 * the road to add a stop there. Every change is saved at once and undone if saving fails.
 */
export function LessonPathView({
  lessons,
  items,
  reviews,
  error,
  isAdmin,
  language,
  onOpenLesson,
  onReload,
  selectedLevel,
  onLevelChange,
}: {
  lessons: PathLesson[] | null;
  items: PathItem[];
  reviews: ReviewSuggestion[];
  error: string;
  isAdmin: boolean;
  language: string | null;
  onOpenLesson: (lesson: PathLesson) => void;
  onReload: () => Promise<void>;
  selectedLevel?: Level;
  onLevelChange: (level: Level, keepPosition?: boolean) => void;
}) {
  const saveFn = useServerFn(adminSavePathLayout);
  const { code } = useLearnerLanguage();
  // The titles translated so far, by stop: they stay when the learner turns to another page.
  const [ownTitles, setOwnTitles] = useState<{ code: string; titles: Record<string, string> }>({
    code,
    titles: {},
  });
  // The units and stops as this learner reads them: in their own language once it is there, until
  // then in English where the course has it (admins edit the originals).
  const shownItems = useMemo(() => {
    if (code === "ar" || isAdmin) return items;
    const own = ownTitles.code === code ? ownTitles.titles : {};
    return items.map((item) => ({
      ...item,
      title: own[item.id] ?? pathTitleFor(item.title, "en", language),
    }));
  }, [code, isAdmin, items, language, ownTitles]);
  const addFn = useServerFn(adminAddPathItem);
  const deleteItemFn = useServerFn(adminDeletePathItem);
  const renameFn = useServerFn(adminRenamePathItem);
  const navigate = useNavigate();
  const mayOpen = useServiceOpen();
  const lessonStatus = useServerFn(adminSetLessonStatus);
  const [hint, setHint] = useState("");
  // Free order only relaxes the sequencing (any lesson can be opened); it does
  // not change what the learner can access.
  const [freeOrder, setFreeOrder] = useState(false);
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState<ContentRequest | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [sheet, setSheet] = useState<PathItem | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState("");
  const [dragId, setDragId] = useState("");
  const [overId, setOverId] = useState("");
  const [guideUnit, setGuideUnit] = useState<PathUnit | null>(null);
  const [party, setParty] = useState<PathUnit | null>(null);
  const [away, setAway] = useState<"up" | "down" | null>(null);

  useEffect(() => {
    setFreeOrder(window.localStorage.getItem(FREE_ORDER_KEY) === "1");
    return installSoundUnlock();
  }, []);

  // The server's lists, merged into one road (kept local so a move shows at once).
  useEffect(() => {
    if (!lessons) return;
    setNodes(mergePath(lessons, shownItems) as Node[]);
  }, [lessons, shownItems]);

  function toggleFreeOrder() {
    setFreeOrder((current) => {
      window.localStorage.setItem(FREE_ORDER_KEY, current ? "0" : "1");
      return !current;
    });
  }

  const { language: learning, languages } = useLearningLanguage();
  const lessonList = lessons ?? [];
  // Lessons in road order (the server's order), for the level a learner chose to start from.
  const lessonOrder = useMemo(
    () => nodes.flatMap((node) => (node.type === "lesson" ? [node.lesson] : [])),
    [nodes],
  );
  const [startLevel, setStartLevel] = useState<Level | null>(null);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(startLevelKey(language));
      setStartLevel(saved ? normalizeLevel(saved) : null);
    } catch {
      setStartLevel(null);
    }
  }, [language]);
  const states = useMemo(() => {
    const map = statesFrom(lessonOrder, (lesson) => lesson.level, startLevel);
    // An admin sees the whole curriculum: no lesson waits its turn for them.
    if (isAdmin) for (const [id, state] of map) if (state === "locked") map.set(id, "open");
    return map;
  }, [lessonOrder, startLevel, isAdmin]);
  const stateOf = (lesson: PathLesson): ViewState => states.get(lesson.id) ?? lesson.state;
  // The words stops are a chain of their own: each opens when the one before it is finished,
  // whatever happened in the lessons between them (rita-path-chains.ts).
  const words = useMemo(() => {
    const chain = wordsChain(nodes);
    const map = wordsStates(chain, startLevel);
    const reach = wordsReach(chain, map);
    if (isAdmin) for (const [id, state] of map) if (state === "locked") map.set(id, "open");
    return { states: map, reach, current: chain.find((stop) => map.get(stop.id) === "current") };
  }, [nodes, startLevel, isAdmin]);
  const currentWords = nodes.find(
    (node): node is Extract<Node, { type: "item" }> =>
      node.type === "item" && node.item.id === words.current?.id,
  )?.item;
  const current = lessonOrder.find((lesson) => states.get(lesson.id) === "current");
  const lowest = lessonOrder.length
    ? Math.min(...lessonOrder.map((lesson) => levelRank(lesson.level)))
    : 0;
  const headerLevel: Level =
    current?.level ?? startLevel ?? lessonOrder[0]?.level ?? normalizeLevel(null);
  // The highest level a learner may open: the one with their current lesson, or the last level
  // once every lesson is done.
  const learnerLevel: Level =
    current?.level ??
    (lessonOrder.length > 0 && lessonOrder.every((lesson) => states.get(lesson.id) === "done")
      ? lessonOrder.reduce<Level>(
          (top, lesson) => (levelRank(lesson.level) > levelRank(top) ? lesson.level : top),
          lessonOrder[0].level,
        )
      : headerLevel);

  function startFrom(level: Level | null) {
    try {
      if (level) window.localStorage.setItem(startLevelKey(language), level);
      else window.localStorage.removeItem(startLevelKey(language));
    } catch {
      /* private mode: the choice lasts until the page closes */
    }
    setStartLevel(level);
    confirmSound();
  }

  // A learner sees their own level or an earlier one; the next opens when they finish theirs, in
  // the lessons or in the words. The page opens on the level of their lessons.
  const reachLevel: Level =
    words.reach && levelRank(words.reach) > levelRank(learnerLevel) ? words.reach : learnerLevel;
  const pageLevel = shownLevel(selectedLevel ?? learnerLevel, reachLevel, isAdmin);
  const previousLevel = CEFR[levelRank(pageLevel) - 1];
  const followingLevel = nextLevel(pageLevel);
  const followingOpen = !!followingLevel && canOpenLevel(followingLevel, reachLevel, isAdmin);
  const hasFollowingContent = nodes.some((node) => {
    const level = node.type === "lesson" ? node.lesson.level : node.item.map_level;
    return level !== undefined && levelRank(level) > levelRank(pageLevel);
  });
  const allRows = useMemo(
    () =>
      levelPageRows(nodes, pageLevel, (node) => ({
        level: node.type === "lesson" ? node.lesson.level : null,
        finishOf:
          node.type === "item" && node.item.kind === "finish"
            ? normalizeLevel(node.item.title)
            : null,
        itemLevel: node.type === "item" ? node.item.map_level : undefined,
        counts: node.type === "item" && isTrackedWords(node.item),
        done: (node.type === "lesson" ? states : words.states).get(idOf(node)) === "done",
      })),
    [nodes, pageLevel, states, words],
  );
  // ---- units: the level is shown one short unit at a time (see rita-path-units.ts) ----
  const units = useMemo(
    () =>
      unitsOf(
        pageLevel,
        allRows.map((r): UnitStop => {
          if (r.type === "banner") return { kind: "banner" };
          if (r.type === "node" && r.node.type === "lesson")
            return { kind: "lesson", state: states.get(r.node.lesson.id) ?? r.node.lesson.state };
          if (r.type === "node" && r.node.type === "item" && r.node.item.kind === "unit")
            return { kind: "marker", id: r.node.item.id, title: r.node.item.title };
          const wordsState = r.type === "node" ? words.states.get(idOf(r.node)) : undefined;
          if (wordsState) return { kind: "words", state: wordsState };
          return { kind: "stop" };
        }),
      ),
    [allRows, pageLevel, states, words],
  );
  const frontier = frontierUnit(units);
  const reached = reachedUnit(units);
  // An admin (and «ترتيب حر») may open every unit; a learner opens up to the furthest one reached.
  const openAll = isAdmin || freeOrder;
  const canOpenUnit = (index: number) =>
    openAll ? index >= 0 && index < units.length : unitOpen(units, index, reached);
  const [unitChoice, setUnitChoice] = useState<{ level: Level; key: string } | null>(null);
  const [unitMove, setUnitMove] = useState<"next" | "back">("next");
  const chosen =
    unitChoice && unitChoice.level === pageLevel
      ? units.findIndex((unit) => unit.key === unitChoice.key)
      : -1;
  const unitIndex = chosen >= 0 && canOpenUnit(chosen) ? chosen : Math.max(0, frontier);
  // The road shows a page of UNITS_PER_PAGE units at once: the page holding the chosen unit.
  const page = pageOfUnit(unitIndex);
  const pages = pageCount(units);
  const { start: pageStart, end: pageEnd } = pageSpan(units, page);
  const pageList = useMemo(() => units.slice(pageStart, pageEnd), [units, pageStart, pageEnd]);
  const pageUnit: PathUnit | undefined = units[unitIndex];
  /** The first unit of the next page, which the gate at the end of the road opens. */
  const nextUnit: PathUnit | undefined = units[pageEnd];
  const nextOpen = nextUnit ? canOpenUnit(pageEnd) : false;
  const pageHasCurrent = pageList.some((unit) => unit.current);
  const pageHasWords = pageList.some((unit) => unit.words);
  const pageLessons = pageList.reduce((sum, unit) => sum + unit.lessons, 0);
  const pageDoneCount = pageList.reduce((sum, unit) => sum + unit.done, 0);
  const pageDone = pageList.length > 0 && pageList.every(unitDone);
  const nextPageEnd = nextUnit ? pageSpan(units, page + 1).end : pageEnd;
  // Learners and admins see a page of units; editing shows the whole level.
  const unitMode = !editing && Boolean(pageUnit);

  function goUnit(index: number) {
    const unit = units[index];
    if (!unit || !canOpenUnit(index)) return;
    const samePage = pageOfUnit(index) === page;
    if (!samePage) setUnitMove(index < unitIndex ? "back" : "next");
    setUnitChoice({ level: pageLevel, key: unit.key });
    setHint("");
    confirmSound();
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heading = samePage
      ? board.current?.querySelector<HTMLElement>(`[data-unit="${CSS.escape(unit.key)}"]`)
      : null;
    if (heading) heading.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    else window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  }

  // A unit finished since the last visit gets its moment once (remembered on the device, per
  // language and level). The first visit only remembers what was already finished.
  useEffect(() => {
    if (!lessons || editing || !units.length) return;
    const key = `${celebratedKey(language)}:${pageLevel}`;
    const finished = units.filter((unit) => unit.lessons > 0 && unitDone(unit)).map((u) => u.key);
    let seen: unknown = null;
    try {
      const saved = window.localStorage.getItem(key);
      seen = saved ? JSON.parse(saved) : null;
    } catch {
      seen = null;
    }
    const remember = (keys: string[]) => {
      try {
        window.localStorage.setItem(key, JSON.stringify([...new Set(keys)]));
      } catch {
        /* private mode: nothing to remember */
      }
    };
    if (!Array.isArray(seen)) {
      remember(finished);
      return;
    }
    const known = seen.map(String);
    const fresh = units.find(
      (unit) => unit.lessons > 0 && unitDone(unit) && !known.includes(unit.key),
    );
    if (!fresh) return;
    remember([...known, ...finished]);
    setParty(fresh);
  }, [lessons, editing, units, language, pageLevel]);

  type ViewRow =
    | (typeof allRows)[number]
    | { type: "unit"; unit: PathUnit }
    | { type: "gate"; unit: PathUnit; open: boolean };
  const rows = useMemo((): ViewRow[] => {
    if (editing) return allRows.filter((r) => r.type !== "finish");
    if (!units.length) return allRows;
    const stops = (list: typeof allRows) =>
      list.filter((r) => !(r.type === "node" && isMarker(r.node)));
    if (!unitMode || !pageUnit) {
      const out: ViewRow[] = [];
      allRows.forEach((r, index) => {
        const starts = units.find((unit) => unit.start === index);
        if (starts && units.length > 1) out.push({ type: "unit", unit: starts });
        if (!(r.type === "node" && isMarker(r.node))) out.push(r);
      });
      return out;
    }
    // A page: the level's banner on the first one, then each unit under its own heading.
    const banner = allRows[0];
    const out: ViewRow[] = page === 0 && banner?.type === "banner" ? [banner] : [];
    for (const unit of pageList) {
      if (units.length > 1) out.push({ type: "unit", unit });
      out.push(...stops(allRows.slice(unit.start, unit.end)));
    }
    if (nextUnit) out.push({ type: "gate", unit: nextUnit, open: nextOpen });
    return out;
  }, [allRows, editing, units, unitMode, pageUnit, page, pageList, nextUnit, nextOpen]);
  // «لغتك»: the names on this page of the road (units, stops, what comes next) are asked for in the
  // learner's language, and take the place of the English when they come.
  const originals = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const titleIds = useMemo(() => {
    const ids = rows.map((r) =>
      r.type === "unit" || r.type === "gate" ? r.unit.key : r.type === "node" ? idOf(r.node) : "",
    );
    if (currentWords) ids.unshift(currentWords.id);
    return [...new Set(ids)]
      .filter((id) => {
        const item = originals.get(id);
        return (
          item &&
          item.kind !== "finish" &&
          pathItemTitle(item) === item.title &&
          titleNeedsTranslation(item.title, code, language)
        );
      })
      .slice(0, MAX_TITLES);
  }, [code, currentWords, language, originals, rows]);
  const { visit: titleVisit } = useSiteTranslation("titles", titleIds, { enabled: !isAdmin });
  useEffect(() => {
    if (!titleVisit || isAdmin) return;
    const found: Record<string, string> = {};
    for (const id of titleIds) {
      const { title } = originals.get(id)!;
      const own = pathTitleIn(title, code, language, titleVisit);
      if (own !== pathTitleFor(title, "en", language)) found[id] = own;
    }
    setOwnTitles((old) => {
      const titles = old.code === code ? old.titles : {};
      const same = old.code === code && Object.keys(found).every((id) => titles[id] === found[id]);
      return same ? old : { code, titles: { ...titles, ...found } };
    });
  }, [code, isAdmin, language, originals, titleIds, titleVisit]);
  const lastNodeOnPage = allRows
    .slice()
    .reverse()
    .find((r) => r.type === "node");
  const nextLevelIndex = nodes.findIndex(
    (node) => node.type === "lesson" && levelRank(node.lesson.level) > levelRank(pageLevel),
  );
  const endOfPage =
    lastNodeOnPage?.type === "node"
      ? lastNodeOnPage.nodeIndex + 1
      : nextLevelIndex < 0
        ? nodes.length
        : nextLevelIndex;
  const hasPageLessons = lessonOrder.some((lesson) => lesson.level === pageLevel);

  function showLevel(level: Level) {
    setHint("");
    setAdding(null);
    onLevelChange(level);
  }

  async function removeLesson(lesson: PathLesson) {
    const title = lesson.title_ar || lesson.title;
    if (!window.confirm(`إزالة «${title}» من المسار وإعادته إلى المسوّدة؟`)) return;
    // Pin this page before refreshing in case the removed lesson was the current lesson.
    if (!selectedLevel) onLevelChange(pageLevel, true);
    setBusy(true);
    try {
      await lessonStatus({ data: { lessonId: lesson.id, status: "draft" } });
      setNodes((previous) => previous.filter((node) => idOf(node) !== lesson.id));
      await onReload();
      toast.success("انشال الدرس من المسار وصار مسوّدة.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "تعذّرت إزالة الدرس. جرّب مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(item: PathItem) {
    if (!window.confirm(`أكيد بدك تحذف «${pathItemTitle(item)}» من المسار؟`)) return;
    setBusy(true);
    try {
      await deleteItemFn({ data: { id: item.id } });
      setNodes((previous) => previous.filter((node) => idOf(node) !== item.id));
      await onReload();
      toast.success("انحذفت المحطة من المسار.");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "تعذّر حذف المحطة. جرّب مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  const counts = new Map<Level, LevelCount>();
  for (const r of allRows) if (r.type === "banner") counts.set(r.level, r.count);

  const row = editing ? ROW_EDITING : ROW;
  const layout = useMemo(() => {
    let top = 0;
    let stop = 0;
    return rows.map((r) => {
      const h =
        r.type === "banner"
          ? BANNER_ROW
          : r.type === "unit"
            ? UNIT_ROW
            : r.type === "gate"
              ? GATE_ROW
              : row;
      const isStop = r.type === "node" || r.type === "finish";
      const x = isStop ? WIDTH / 2 + ZIGZAG[stop++ % ZIGZAG.length] : WIDTH / 2;
      // The road runs into the top of the next unit's card.
      const y = isStop ? top + NODE_TOP + NODE / 2 : r.type === "gate" ? top + 48 : top + h / 2;
      const entry = { top, h, x, y };
      top += h;
      return entry;
    });
  }, [rows, row]);
  const segment = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const midY = (from.y + to.y) / 2;
    return `M${from.x} ${from.y} C${from.x} ${midY} ${to.x} ${midY} ${to.x} ${to.y}`;
  };
  const points = layout;
  const currentRow = rows.findIndex(
    (r) =>
      r.type === "node" && r.node.type === "lesson" && states.get(r.node.lesson.id) === "current",
  );
  const road = points
    .slice(1)
    .map((point, index) => segment(points[index], point))
    .join(" ");
  const walked = points
    .slice(1, Math.max(0, currentRow) + 1)
    .map((point, index) => segment(points[index], point))
    .join(" ");
  const last = layout[layout.length - 1];
  const height = (last ? last.top + last.h : row) + (editing ? 130 : 30);
  const nodeRows = rows.flatMap((r, index) => (r.type === "node" ? [index] : []));

  function open(node: Node) {
    // Without a subscription the path shows, but no stop or lesson opens (admins editing go on).
    if (!editing && !mayOpen()) return;
    if (
      !editing &&
      !freeOrder &&
      node.type === "item" &&
      words.states.get(node.item.id) === "locked"
    ) {
      const before = currentWords ? pathItemTitle(currentWords) : "";
      setHint(
        lt(
          `خلّص الكلمات بالترتيب: كمّل «${before}» أول، وبعدها بيفتح اللي بعده.`,
          `Words open in order: finish "${before}" first, then the next one opens.`,
        ),
      );
      return;
    }
    if (node.type === "item" && node.item.kind === "exercises") {
      // Admins manage a stop's content while editing (or when it is still empty); otherwise
      // everyone, admins included, opens the exercises to solve them.
      if (isAdmin && (editing || !exerciseCount(node.item))) setContent({ item: node.item });
      else if (exerciseMode(node.item) === "quiz")
        // A quiz stop opens its own page (one question at a time, with sounds).
        void navigate({ to: "/path-quiz/$itemId", params: { itemId: node.item.id } });
      else if (exerciseMode(node.item) === "clips" && node.item.clip_ids?.length)
        // A film & GIF stop opens its own page (watch, understand, practise).
        void navigate({ to: "/path-clips/$itemId", params: { itemId: node.item.id } });
      else if (exerciseMode(node.item) === "words" && node.item.word_count) {
        // A words stop opens its own page (meet the words, understand, practise). Its first word is
        // said as it opens, which an iPad allows only if this tap opens the sound.
        wakeAudio();
        void navigate({ to: "/path-words/$itemId", params: { itemId: node.item.id } });
      } else if (exerciseCount(node.item)) setSheet(node.item);
      else setHint(lt("لسا ما انضافت تمارين لهاي المحطة.", "This stop has no exercises yet."));
      return;
    }
    if (editing) {
      if (isAdmin) {
        // A lesson is reviewed and published on its own page; an exercise stop opens here.
        if (node.type === "lesson")
          void navigate({ to: "/admin/publish", search: { lesson: node.lesson.id } });
        else if (node.item.kind === "unit") void renameUnit(node.item);
        else setContent({ item: node.item });
      }
      return;
    }
    if (node.type === "item") {
      if (node.item.kind === "finish") {
        showFinish(normalizeLevel(node.item.title));
        return;
      }
      setSheet(node.item);
      return;
    }
    if (stateOf(node.lesson) === "locked" && !freeOrder) {
      if (current?.experience === "study" && node.lesson.experience === "study") {
        const before = current.title || current.title_ar;
        setHint(
          lt(
            `ادرس «${before}» 3 دقايق أول، وبعدها بيفتح الدرس اللي بعده.`,
            `Study "${before}" for 3 minutes first, then the next lesson opens.`,
          ),
        );
        return;
      }
      setHint(
        lt(
          "أكمل الدرس الحالي أولاً لفتح هذا الدرس — أو فعّل «ترتيب حر» فوق.",
          'Finish the current lesson first to open this one, or turn on "Free order" above.',
        ),
      );
      return;
    }
    onOpenLesson(node.lesson);
  }

  function showFinish(level: Level) {
    const count = counts.get(level) ?? { lessons: 0, done: 0 };
    const finished = count.lessons > 0 && count.done >= count.lessons;
    // Learners are never told how many lessons a level holds; editing still shows the count.
    setHint(
      finished
        ? lt(`خلّصت المستوى ${level} كله. برافو!`, `You finished all of ${level}. Well done!`)
        : editing
          ? `خلّصت ${count.done} من ${count.lessons} دروس بالمستوى ${level}. كمّل للنهاية.`
          : lt("كمّل وحدة وحدة لتوصل لخط النهاية.", "Go unit by unit to reach the finish line."),
    );
  }

  function openReview(review: ReviewSuggestion) {
    const lesson = lessonList.find((item) => item.id === review.id);
    if (lesson) onOpenLesson(lesson);
  }

  // ---- editing: hold, drag onto another stop, drop to swap ----
  const board = useRef<HTMLDivElement>(null);
  const press = useRef<{
    id: string;
    pointerId: number;
    x: number;
    y: number;
    timer: number;
    active: boolean;
    grabX: number;
    grabY: number;
    el: HTMLElement;
    over: string;
    moved: boolean;
  } | null>(null);
  const swallowClick = useRef(false);

  // Off-screen drawings and the road's lights stop repainting until they scroll back in.
  useOffscreenStill(board, [
    lessons,
    Boolean(lastNodeOnPage),
    editing,
    unitMode,
    pageLevel,
    page,
    road,
  ]);

  // «ارجع لدرسك» shows while the current lesson is out of sight on its unit's page.
  useEffect(() => {
    if (!unitMode || !pageHasCurrent) {
      setAway(null);
      return;
    }
    const el = board.current?.querySelector<HTMLElement>('[data-state="current"]');
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setAway(null);
        else setAway(entry.boundingClientRect.top < 0 ? "up" : "down");
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [unitMode, pageHasCurrent, rows]);

  const endPress = useCallback(() => {
    const state = press.current;
    if (!state) return;
    window.clearTimeout(state.timer);
    state.el.style.transform = "";
    press.current = null;
    setDragId("");
    setOverId("");
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>, node: Node) {
    if (!editing || busy || event.button > 0) return;
    const el = event.currentTarget;
    const id = idOf(node);
    press.current = {
      id,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: 0,
      active: false,
      grabX: 0,
      grabY: 0,
      el,
      over: "",
      moved: false,
    };
    press.current.timer = window.setTimeout(() => {
      const state = press.current;
      if (!state || state.id !== id || state.moved) return;
      state.active = true;
      const rect = el.getBoundingClientRect();
      state.grabX = state.x - rect.left;
      state.grabY = state.y - rect.top;
      try {
        el.setPointerCapture(state.pointerId);
      } catch {
        /* the pointer may already be gone */
      }
      navigator.vibrate?.(12);
      menuOpenSound();
      setDragId(id);
    }, HOLD_MS);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const state = press.current;
    if (!state || event.pointerId !== state.pointerId) return;
    if (!state.active) {
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) > 8) state.moved = true;
      return;
    }
    const box = board.current?.getBoundingClientRect();
    if (!box) return;
    const left = event.clientX - box.left - state.grabX;
    const top = event.clientY - box.top - state.grabY;
    state.el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) scale(1.1)`;
    // The stop under the finger (by its centre) is the one it will swap with.
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best = "";
    let bestIndex = -1;
    let bestDistance = 72;
    rows.forEach((r, index) => {
      if (r.type !== "node") return;
      const centre = layout[index];
      const id = idOf(r.node);
      if (id === state.id) return;
      const distance = Math.hypot(centre.x - px, centre.y - py);
      if (distance < bestDistance) {
        best = id;
        bestIndex = index;
        bestDistance = distance;
      }
    });
    if (best !== state.over) {
      state.over = best;
      setOverId(best);
      if (best) optionNote(bestIndex);
    }
    // Near the top or bottom of the screen the page follows the finger.
    if (event.clientY < 90) window.scrollBy(0, -14);
    else if (event.clientY > window.innerHeight - 90) window.scrollBy(0, 14);
  }

  async function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const state = press.current;
    if (!state || event.pointerId !== state.pointerId) return;
    if (!state.active) {
      endPress();
      return;
    }
    swallowClick.current = true;
    const target = state.over;
    const from = state.id;
    endPress();
    if (!target) {
      menuCloseSound();
      return;
    }
    const before = nodes;
    const order = swapRefs(before.map(refOf), from, target);
    const byId = new Map(before.map((node) => [idOf(node), node]));
    const next = order.map((ref) => byId.get(ref.id)!) as Node[];
    setNodes(next);
    confirmSound();
    setBusy(true);
    try {
      await saveFn({ data: { list: order } });
      await onReload();
    } catch (cause) {
      setNodes(before);
      toast.error(cause instanceof Error ? cause.message : "ما انحفظ الترتيب. جرّب مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  async function renameUnit(item: PathItem) {
    const name = window.prompt("اسم الوحدة (هدفها، مثلاً «تعريف عن حالك»):", item.title);
    if (name === null || !name.trim() || name.trim() === item.title) return;
    setBusy(true);
    try {
      await renameFn({ data: { id: item.id, title: name.trim().slice(0, 120) } });
      await onReload();
      confirmSound();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "ما انحفظ الاسم. جرّب مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  async function add(stop: NewStop, index: number) {
    setAdding(null);
    let unitName = "";
    if (stop === "unit") {
      const name = window.prompt("اسم الوحدة الجديدة (هدفها، مثلاً «تعريف عن حالك»):", "");
      if (name === null) return;
      unitName = name.trim().slice(0, 120) || "وحدة جديدة";
    }
    setBusy(true);
    const kind: PathItemKind =
      stop === "quiz" || stop === "clips" || stop === "words" ? "exercises" : stop;
    try {
      const created = await addFn({
        data: {
          language,
          level: pageLevel,
          kind,
          ...(kind === "exercises" && { mode: stop as ExerciseMode }),
          title: stop === "finish" ? pageLevel : stop === "unit" ? unitName : NEW_STOP_TITLE[stop],
          list: nodes.map(refOf),
          index,
        },
      });
      setNodes((list) => [
        ...list.slice(0, index),
        { type: "item", item: created },
        ...list.slice(index),
      ]);
      // A new quiz, clips or resources stop opens straight on its content.
      if (kind !== "finish" && kind !== "unit") setContent({ item: created });
      setFresh(created.id);
      confirmSound();
      window.setTimeout(() => setFresh(""), 900);
      await onReload();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      toast.error(
        stop === "unit" && /kind_check|check constraint/i.test(message)
          ? "الوحدات بحاجة لتحديث قاعدة البيانات: طبّق ملف SQL الوحدات أولاً."
          : message || "ما انضافت المحطة. جرّب مرة ثانية.",
      );
    } finally {
      setBusy(false);
    }
  }

  // The + buttons: in the gap between every two stops, and one after the last.
  const gap = (row - STOP_HEIGHT) / 2;
  const lastNode = layout[nodeRows[nodeRows.length - 1]];
  const pluses = editing
    ? [
        ...nodeRows.slice(1).map((rowIndex, index) => {
          const previous = rows[nodeRows[index]];
          return {
            index: previous.type === "node" ? previous.nodeIndex + 1 : endOfPage,
            x: (layout[nodeRows[index]].x + layout[rowIndex].x) / 2,
            y: layout[rowIndex].top - gap / 2,
          };
        }),
        {
          index: endOfPage,
          x: lastNode ? lastNode.x : WIDTH / 2,
          y: lastNode ? lastNode.top + row - gap + 34 : BANNER_ROW + 12,
        },
      ]
    : [];

  function renderRow(r: (typeof rows)[number], index: number) {
    const place = layout[index];
    if (r.type === "unit") {
      return (
        <UnitHeading
          key={`unit-${r.unit.key}`}
          unit={r.unit}
          top={place.top}
          index={index}
          open={canOpenUnit(units.indexOf(r.unit))}
          onGuide={unitMode ? () => setGuideUnit(r.unit) : undefined}
        />
      );
    }
    if (r.type === "gate") {
      return (
        <UnitGate
          key={`gate-${r.unit.key}`}
          unit={r.unit}
          last={units[nextPageEnd - 1] ?? r.unit}
          open={r.open}
          top={place.top}
          index={index}
          onOpen={() => goUnit(units.indexOf(r.unit))}
        />
      );
    }
    if (r.type === "banner") {
      return (
        <LevelBanner
          key={`${r.type}-${r.level}-${index}`}
          row={r}
          top={place.top}
          index={index}
          editing={editing}
          startLevel={startLevel}
          lowest={lowest}
          onStart={startFrom}
          learner={!editing}
        />
      );
    }
    if (r.type === "finish") {
      return (
        <FinishStop
          key={`finish-${r.level}-${index}`}
          level={r.level}
          count={r.count}
          x={place.x}
          top={place.top}
          index={index}
          onOpen={() => showFinish(r.level)}
          learner={!editing}
        />
      );
    }
    const node = r.node;
    const id = idOf(node);
    const centre = place;
    const look = LOOK[lookOf(node)];
    const lesson = node.type === "lesson" ? node.lesson : null;
    const state = lesson ? stateOf(lesson) : (words.states.get(id) ?? null);
    const locked = state === "locked";
    const isCurrent = state === "current";
    // The learner's place on the road is their lesson; the next words stop has its own mark.
    const shownState = isCurrent && !lesson ? "next" : (state ?? undefined);
    const finishLevel =
      node.type === "item" && node.item.kind === "finish" ? normalizeLevel(node.item.title) : null;
    const finishCount = finishLevel ? counts.get(finishLevel) : undefined;
    const finished = Boolean(
      finishCount && finishCount.lessons > 0 && finishCount.done >= finishCount.lessons,
    );
    const title = lesson
      ? lesson.title || lesson.title_ar
      : finishLevel
        ? lt(`نهاية ${finishLevel}`, `End of ${finishLevel}`)
        : node.type === "item"
          ? pathItemTitle(node.item)
          : "";
    return (
      <Fragment key={id}>
        <button
          type="button"
          onClick={() => {
            if (swallowClick.current) {
              swallowClick.current = false;
              return;
            }
            open(node);
          }}
          onPointerDown={(event) => onPointerDown(event, node)}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => void onPointerUp(event)}
          onPointerCancel={endPress}
          onContextMenu={(event) => editing && event.preventDefault()}
          className="lp-node"
          data-state={editing ? undefined : shownState}
          data-drag={dragId === id ? "" : undefined}
          data-over={overId === id ? "" : undefined}
          data-fresh={fresh === id ? "" : undefined}
          style={{
            ["--x" as string]: `${centre.x - 85}px`,
            ["--y" as string]: `${place.top}px`,
            ["--i" as string]: index,
            ["--c" as string]: finished ? "#c88a12" : look.color,
            ["--soft" as string]: finished ? "#fff6df" : look.soft,
          }}
          aria-label={`${title} — ${wordOf(look)}${locked ? lt(" (مقفل)", " (locked)") : state === "done" ? lt(" (مخلّص)", " (done)") : ""}`}
        >
          {isCurrent && !editing && (
            <span className={`lp-here ${lesson ? "" : "is-next"}`}>
              {lesson ? lt("إنت هون", "You're here") : lt("كلماتك الجاية", "Your next words")}
            </span>
          )}
          <span className="block" style={{ height: NODE_TOP - 4 }} aria-hidden="true" />
          <span className="lp-disc" data-art={lookOf(node)} style={{ width: NODE, height: NODE }}>
            <PathStopArt
              kind={lookOf(node)}
              mood={stopMood({
                state: editing ? null : state,
                finished,
                empty:
                  node.type === "item" &&
                  ((node.item.kind === "exercises" && !exerciseCount(node.item)) ||
                    (node.item.kind === "resources" && !node.item.resource_count)),
              })}
              level={finishLevel}
            />
            {locked && (
              <span className="lp-badge is-lock">
                <Lock size={15} />
              </span>
            )}
            {state === "done" && (
              <span className="lp-badge is-done">
                <Check size={20} strokeWidth={3.4} aria-hidden="true" />
              </span>
            )}
            {node.type === "item" && node.item.kind === "resources" && (
              <span className="lp-count">{node.item.resource_count}</span>
            )}
            <span className="lp-pill">{wordOf(look)}</span>
          </span>
          <span className={`lp-title ${locked ? "is-locked" : ""}`}>{title}</span>
          {state === "done" && !editing ? (
            <span className="lp-sub is-done">{lt("مخلّص", "Done")}</span>
          ) : lesson ? (
            lesson.in_progress && !locked ? (
              <span className="lp-sub is-accent">{lt("قيد التقدّم", "In progress")}</span>
            ) : (
              <span className="lp-sub">
                {lesson.kind === "vocabulary" ? lt("كلمات", "Words") : lt("قواعد", "Grammar")}
                {lesson.objective_count > 0
                  ? lt(` · ${lesson.objective_count} أهداف`, ` · ${lesson.objective_count} goals`)
                  : ""}
              </span>
            )
          ) : node.type === "item" && node.item.kind === "resources" ? (
            <span className="lp-sub">{lt("ملفات وروابط", "Files and links")}</span>
          ) : finishLevel ? (
            <span className="lp-sub">{finishLine(finishCount, !editing)}</span>
          ) : node.type === "item" && node.item.kind === "unit" ? (
            <span className="lp-sub">بداية وحدة · اكبس لتغيّر اسمها</span>
          ) : (
            <span className="lp-sub">
              {node.type === "item" && exerciseCount(node.item)
                ? exerciseMode(node.item) === "quiz"
                  ? lt(`${exerciseCount(node.item)} أسئلة`, `${exerciseCount(node.item)} questions`)
                  : exerciseMode(node.item) === "clips"
                    ? lt(`${exerciseCount(node.item)} مقاطع`, `${exerciseCount(node.item)} clips`)
                    : exerciseMode(node.item) === "words"
                      ? lt(`${exerciseCount(node.item)} كلمة`, `${exerciseCount(node.item)} words`)
                      : lt(
                          `تمارين المحطة · ${exerciseCount(node.item)}`,
                          `Exercises · ${exerciseCount(node.item)}`,
                        )
                : isAdmin
                  ? "اضغط لإضافة المحتوى"
                  : lt("قريباً", "Coming soon")}
            </span>
          )}
        </button>
        {editing && isAdmin && lesson && (
          <button
            type="button"
            className="lp-del"
            style={{ top: place.top + 178, left: centre.x }}
            disabled={busy}
            aria-label={`إزالة من المسار · ${title}`}
            onClick={() => void removeLesson(lesson)}
          >
            <Trash2 size={14} /> إزالة
          </button>
        )}
        {editing &&
          isAdmin &&
          node.type === "item" &&
          (node.item.kind === "exercises" ||
            node.item.kind === "resources" ||
            node.item.kind === "unit") && (
            <button
              type="button"
              className="lp-del"
              style={{ top: place.top + 178, left: centre.x }}
              disabled={busy}
              aria-label={`احذف المحطة · ${title}`}
              onClick={() => void removeItem(node.item)}
            >
              <Trash2 size={14} /> احذف
            </button>
          )}
      </Fragment>
    );
  }

  // The bar at the bottom: the learner's lesson, or their next words once this level has none left.
  const bar =
    current?.level === pageLevel
      ? {
          label: lt("الدرس الحالي", "Current lesson"),
          title: current.title || current.title_ar,
          go: () => onOpenLesson(current),
        }
      : currentWords && words.current?.level === pageLevel
        ? {
            label: lt("كلماتك الجاية", "Your next words"),
            title: pathItemTitle(currentWords),
            go: () => open({ type: "item", item: currentWords }),
          }
        : null;
  const heroCount = counts.get(pageLevel);
  const partyIndex = party ? units.findIndex((unit) => unit.key === party.key) : -1;

  return (
    <main
      dir={lt("rtl", "ltr")}
      className={`edith-premium lp min-h-screen bg-white pb-32 text-[var(--pp-ink)] ${isAdmin && content ? "pc-path-open" : ""}`}
      data-editing={editing ? "" : undefined}
      style={{ fontFamily: "var(--font-grotesk)" }}
    >
      <header className="lp-top sticky top-0 z-30">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/learn" hash="rita" aria-label={lt("رجوع", "Back")} className="lp-back">
            {lt("rtl", "ltr") === "rtl" ? <ArrowRight size={20} /> : <ArrowLeft size={20} />}
          </Link>
          <PathLanguage level={pageLevel} />
          <div className="flex items-center gap-1.5">
            {!editing && !isAdmin && (
              <button
                type="button"
                onClick={toggleFreeOrder}
                aria-pressed={freeOrder}
                title={
                  freeOrder
                    ? lt(
                        "الترتيب الحر شغّال: كل الدروس مفتوحة",
                        "Free order is on: every lesson is open",
                      )
                    : lt("افتح أي درس بترتيب حر", "Open any lesson in any order")
                }
                className={`lp-edit ${freeOrder ? "is-on" : ""}`}
              >
                <Shuffle size={14} aria-hidden="true" />
                {lt("ترتيب حر", "Free order")}
              </button>
            )}
            {isAdmin && (
              <Link to="/admin/curricula" className="lp-edit">
                <FolderOpen size={15} /> مصنع الدروس
              </Link>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditing((value) => !value);
                  setAdding(null);
                }}
                aria-pressed={editing}
                className={`lp-edit ${editing ? "is-on" : ""}`}
              >
                {editing ? <Check size={15} /> : <Pencil size={14} />}
                {editing ? "تم" : "تعديل المسار"}
              </button>
            )}
          </div>
        </div>
      </header>

      <section
        className="lp-hero"
        key={unitMode ? `hero-${pageLevel}-${page}` : "hero"}
        data-move={unitMove}
      >
        <div className="lp-hero-text">
          {unitMode && pageList.length > 0 ? (
            <>
              <p className="lp-eyebrow">
                {learning && <LanguageFlag language={learning} size={16} />}
                {pageLevel}
                {pages > 1 && (
                  <>
                    {" · "}
                    {lt(`الصفحة ${page + 1} من ${pages}`, `Page ${page + 1} of ${pages}`)}
                  </>
                )}
                {isAdmin && " · كل المنهاج مفتوح إلك"}
              </p>
              <h2 className="lp-heading">
                {pageList.length > 1 ? (
                  <>
                    {lt("الوحدات", "Units")}{" "}
                    <UnitRange from={pageList[0]} to={pageList[pageList.length - 1]} />
                  </>
                ) : (
                  (pageList[0].title ??
                  lt(`الوحدة ${pageList[0].number}`, `Unit ${pageList[0].number}`))
                )}
              </h2>
              {pageList.length > 1 && (
                <ol
                  className="lp-hero-units"
                  aria-label={lt("وحدات هالصفحة", "Units on this page")}
                >
                  {pageList.map((unit, offset) => {
                    const index = pageStart + offset;
                    const open = canOpenUnit(index);
                    const done = unit.lessons > 0 && unitDone(unit);
                    return (
                      <li key={unit.key}>
                        <button
                          type="button"
                          className="lp-hero-unit"
                          data-state={
                            !open ? "locked" : done ? "done" : unit.current ? "current" : "open"
                          }
                          onClick={() =>
                            open
                              ? goUnit(index)
                              : setHint(
                                  lt(
                                    "خلّص الوحدة اللي قبلها وبتنفتحلك هاي.",
                                    "Finish the unit before it to open this one.",
                                  ),
                                )
                          }
                        >
                          <span className="lp-hero-unit-num" dir="ltr">
                            {done ? (
                              <Check size={14} strokeWidth={3} aria-hidden="true" />
                            ) : !open ? (
                              <Lock size={13} aria-hidden="true" />
                            ) : (
                              unit.number
                            )}
                          </span>
                          <span className="lp-hero-unit-name">
                            {unit.title ?? lt(`الوحدة ${unit.number}`, `Unit ${unit.number}`)}
                          </span>
                          {unit.current && (
                            <span className="lp-hero-unit-tag">{lt("إنت هون", "You're here")}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
              {pageLessons > 0 && (
                <div className="lp-progress">
                  <p>
                    {pageDone ? (
                      pageList.length > 1 ? (
                        lt(
                          "خلّصت وحدات هالصفحة كلها. برافو!",
                          "You finished every unit on this page. Well done!",
                        )
                      ) : (
                        lt("خلّصت هالوحدة كلها. برافو!", "You finished this whole unit. Well done!")
                      )
                    ) : (
                      <>
                        {lt("خلّصت", "Done:")} <b>{pageDoneCount}</b> {lt("من", "of")} {pageLessons}{" "}
                        {pageList.length > 1
                          ? lt("بهالصفحة", "on this page")
                          : lt("بهالوحدة", "in this unit")}
                      </>
                    )}
                  </p>
                  <span
                    className="lp-progress-bar"
                    role="progressbar"
                    aria-label={lt("التقدّم بهالصفحة", "Progress on this page")}
                    aria-valuemin={0}
                    aria-valuemax={pageLessons}
                    aria-valuenow={pageDoneCount}
                  >
                    <span style={{ width: `${(pageDoneCount / pageLessons) * 100}%` }} />
                  </span>
                </div>
              )}
              <div className="lp-hero-actions">
                {current && pageHasCurrent ? (
                  <button
                    type="button"
                    className="lp-continue"
                    onClick={() => onOpenLesson(current)}
                  >
                    <span className="lp-continue-label">{lt("كمّل", "Continue")}</span>
                    <span className="lp-continue-title">{current.title || current.title_ar}</span>
                    <ForwardArrow size={18} />
                  </button>
                ) : currentWords && pageHasWords ? (
                  <button
                    type="button"
                    className="lp-continue"
                    onClick={() => open({ type: "item", item: currentWords })}
                  >
                    <span className="lp-continue-label">{lt("كمّل", "Continue")}</span>
                    <span className="lp-continue-title">{pathItemTitle(currentWords)}</span>
                    <ForwardArrow size={18} />
                  </button>
                ) : nextUnit && nextOpen && (pageDone || openAll) ? (
                  <button type="button" className="lp-continue" onClick={() => goUnit(pageEnd)}>
                    {lt("الصفحة الجاية", "Next page")}
                    <ForwardArrow size={18} />
                  </button>
                ) : null}
                {pageList.length === 1 && (
                  <button
                    type="button"
                    className="lp-guide-open"
                    onClick={() => setGuideUnit(pageList[0])}
                  >
                    <BookOpenText size={17} aria-hidden="true" />
                    {lt("دليل الوحدة", "Unit guide")}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="lp-eyebrow">
                {lt(`المستوى ${pageLevel}`, `Level ${pageLevel}`)}
                {learning ? " · " : ""}
                {learning && <LanguageFlag language={learning} size={16} />}
              </p>
              <h2 className="lp-heading">{lt("دروسك مع يوزيوا", "Your lessons with Uzywa")}</h2>
              {editing && heroCount && heroCount.lessons > 0 && (
                <div className="lp-progress">
                  <p>
                    خلّصت <b>{heroCount.done}</b> من {heroCount.lessons} دروس بـ {pageLevel}
                  </p>
                  <span
                    className="lp-progress-bar"
                    role="progressbar"
                    aria-label={`التقدّم بالمستوى ${pageLevel}`}
                    aria-valuemin={0}
                    aria-valuemax={heroCount.lessons}
                    aria-valuenow={heroCount.done}
                  >
                    <span style={{ width: `${(heroCount.done / heroCount.lessons) * 100}%` }} />
                  </span>
                </div>
              )}
              {current?.level === pageLevel && !editing && (
                <button type="button" className="lp-continue" onClick={() => onOpenLesson(current)}>
                  <span className="lp-continue-label">{lt("كمّل", "Continue")}</span>
                  <span className="lp-continue-title">{current.title || current.title_ar}</span>
                  <ForwardArrow size={18} />
                </button>
              )}
            </>
          )}
        </div>
        <span className="lp-hero-cube" aria-hidden="true">
          <img src="/art/lesson-path/pop-up-city.svg" width="360" height="236" alt="" />
        </span>
      </section>

      {unitMode && pages > 1 && (
        <nav className="lp-units" aria-label={lt("صفحات الوحدات", "Unit pages")}>
          {Array.from({ length: visiblePages(units, undefined, openAll) }, (_, index) => {
            const span = pageSpan(units, index);
            const list = units.slice(span.start, span.end);
            const open = pageOpen(units, index, reached, undefined, openAll);
            const done = list.every((unit) => unit.lessons > 0 && unitDone(unit));
            const here = list.some((unit) => unit.current);
            const first = list[0];
            const lastUnit = list[list.length - 1];
            return (
              <Fragment key={first.key}>
                {index > 0 && <span className="lp-units-line" data-done={done ? "" : undefined} />}
                <button
                  type="button"
                  className="lp-unit-pill"
                  data-state={!open ? "locked" : done ? "done" : here ? "current" : "open"}
                  aria-current={index === page ? "page" : undefined}
                  aria-disabled={!open || undefined}
                  title={list
                    .map((unit) => unit.title ?? lt(`الوحدة ${unit.number}`, `Unit ${unit.number}`))
                    .join(" · ")}
                  aria-label={
                    open
                      ? lt(
                          `الوحدات من ${first.number} إلى ${lastUnit.number}${done ? " · خلصت" : ""}`,
                          `Units ${first.number} to ${lastUnit.number}${done ? " · done" : ""}`,
                        )
                      : lt(
                          `الوحدات من ${first.number} إلى ${lastUnit.number} · مقفولة لحد ما تخلّص اللي قبلها`,
                          `Units ${first.number} to ${lastUnit.number} · locked until you finish the ones before`,
                        )
                  }
                  onClick={() =>
                    open
                      ? goUnit(span.start)
                      : setHint(
                          lt(
                            "خلّص وحدات الصفحة اللي قبلها وبتنفتحلك هاي.",
                            "Finish the units on the page before to open this one.",
                          ),
                        )
                  }
                >
                  {!open ? (
                    <Lock size={14} aria-hidden="true" />
                  ) : done ? (
                    <Check size={15} strokeWidth={3} aria-hidden="true" />
                  ) : null}
                  <UnitRange from={first} to={lastUnit} />
                </button>
              </Fragment>
            );
          })}
        </nav>
      )}

      <section className="mx-auto max-w-md px-4 text-center">
        {isAdmin && lessons && !error && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="lp-edit"
              disabled={busy}
              onClick={() => void add("quiz", endOfPage)}
            >
              <Plus size={16} /> أضف محطة أسئلة
            </button>
            <button
              type="button"
              className="lp-edit"
              disabled={busy}
              onClick={() => void add("clips", endOfPage)}
            >
              <Plus size={16} /> أضف محطة أفلام وGIF
            </button>
            <Link to="/admin/clips" className="lp-edit">
              <Clapperboard size={16} aria-hidden="true" /> مكتبة المقاطع
            </Link>
          </div>
        )}
        {editing && (
          <p className="lp-edit-hint">
            اضغط مطوّلاً على أي محطة واسحبها فوق ثانية عشان يتبدّلوا. اكبس الدرس لتفتح صفحته
            بالمراجعة والنشر، أو + لإضافة تمارين أو ملفات. الوحدات بتنقسم لحالها كل 5 دروس، أو حط
            «بداية وحدة» من + لتحدّدها وتسمّيها.
          </p>
        )}
      </section>

      {reviews.length > 0 && !editing && (
        <section className="mx-auto mt-4 max-w-md px-4">
          <div className="rounded-2xl bg-[var(--pp-grey)] p-3 text-right">
            <p className="text-xs font-bold text-[var(--pp-accent-text)]">
              {lt("مراجعة مقترحة", "Suggested review")}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {reviews.slice(0, 4).map((review) => (
                <button
                  key={review.id}
                  type="button"
                  onClick={() => openReview(review)}
                  className="min-h-10 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[var(--pp-ink)]"
                >
                  {review.title} · {lt(`قبل ${review.daysAgo} يوم`, `${review.daysAgo} days ago`)}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {error && (
        <p className="mx-auto mt-6 max-w-md rounded-2xl bg-red-50 px-4 py-3 text-center text-sm font-bold text-red-700">
          {error}
        </p>
      )}
      {!lessons && !error && (
        <div className="grid place-items-center py-24 text-[var(--pp-accent-text)]">
          <Loader2 className="animate-spin" />
        </div>
      )}
      {lessons && !hasPageLessons && !editing && (
        <div className="mx-auto mt-16 max-w-xs text-center">
          {learning && (
            <span className="mx-auto mb-3 grid w-fit">
              <LanguageFlag language={learning} size={40} />
            </span>
          )}
          <p className="font-semibold text-[var(--pp-ink)]">
            {lt(
              `لسا ما في دروس منشورة للمستوى ${pageLevel}.`,
              `No lessons are published for ${pageLevel} yet.`,
            )}
          </p>
          {!isAdmin && (
            <p className="mt-1 text-sm text-[var(--pp-muted)]">
              {languages.length > 1
                ? lt(
                    "بتقدر تبدّل اللغة من العلم فوق، أو جرّب محادثة حرة مع يوزيوا:",
                    "You can switch the language from the flag above, or try a free talk with Uzywa:",
                  )
                : lt(
                    "جرّب محادثة حرة مع يوزيوا حتى تجهز الدروس:",
                    "Try a free talk with Uzywa while the lessons get ready:",
                  )}
            </p>
          )}
          {isAdmin && (
            <Link to="/admin/curricula" className="rita-btn rita-btn-primary mt-4">
              اصنع دروس للمستوى {pageLevel} بمصنع الدروس
            </Link>
          )}
          {!isAdmin && (
            <Link to="/rita-live" className="rita-btn rita-btn-primary mt-4 gap-2 !inline-flex">
              <MessageCircle size={16} /> {lt("محادثة حرة مع يوزيوا", "Free talk with Uzywa")}
            </Link>
          )}
        </div>
      )}

      {lessons && (lastNodeOnPage || editing) && (
        <div
          ref={board}
          key={unitMode ? `board-${pageLevel}-${page}` : `board-${pageLevel}`}
          className="lp-board relative mx-auto mt-8"
          data-move={unitMode ? unitMove : undefined}
          style={{ width: WIDTH, height }}
        >
          <svg
            className="pointer-events-none absolute inset-0"
            width={WIDTH}
            height={height}
            aria-hidden="true"
          >
            <path d={road} className="lp-road" />
            {walked && <path d={walked} className="lp-road is-walked" />}
            {road &&
              !editing &&
              [0, 1, 2].map((dot) => (
                <circle key={dot} r="2.4" className="lp-spark">
                  <animateMotion
                    dur={`${Math.max(6, nodes.length * 2.4)}s`}
                    // Started in the past, so each light is already on the road (never parked at 0,0).
                    begin={`-${dot * Math.max(2, nodes.length * 0.8)}s`}
                    repeatCount="indefinite"
                    path={road}
                  />
                </circle>
              ))}
          </svg>
          {!editing &&
            nodeRows.map((rowIndex, index) => {
              const next = layout[rowIndex + 1];
              if (index % 2 === 1 || !next || rows[rowIndex + 1].type !== "node") return null;
              const centre = layout[rowIndex];
              const art = PATH_ART[(index / 2) % PATH_ART.length];
              // Halfway to the next stop, on the side the road is not leaning to.
              const side = (centre.x + next.x) / 2 >= WIDTH / 2 ? -1 : 1;
              return (
                <span
                  key={`doodle-${index}`}
                  className="lp-doodle"
                  aria-hidden="true"
                  style={{
                    left: WIDTH / 2 + side * 148 - 28,
                    top: (centre.y + next.y) / 2 - 24,
                    ["--i" as string]: index,
                  }}
                >
                  <img
                    src={`/art/lesson-path/${art}.svg`}
                    alt=""
                    loading="lazy"
                    width="56"
                    height="49"
                  />
                </span>
              );
            })}

          {!editing &&
            (() => {
              // Uzywa's cube stands beside the current lesson, on the side towards the middle.
              const rowIndex = rows.findIndex(
                (row) =>
                  row.type === "node" &&
                  row.node.type === "lesson" &&
                  stateOf(row.node.lesson) === "current",
              );
              if (rowIndex < 0) return null;
              const place = layout[rowIndex];
              const side = place.x > WIDTH / 2 ? -1 : 1;
              return <PathBuddy left={place.x + side * 100 - 37} top={place.top + 14} />;
            })()}

          {editing || rows.length < 16
            ? rows.map(renderRow)
            : Array.from({ length: Math.ceil(rows.length / 8) }, (_, group) => {
                const first = group * 8;
                const last = layout[Math.min(first + 7, rows.length - 1)];
                const top = layout[first].top - 32;
                return (
                  <div
                    className="lp-row-group"
                    key={first}
                    style={{ top, height: last.top + last.h + 32 - top }}
                  >
                    <div className="lp-row-origin" style={{ top: -top }}>
                      {rows
                        .slice(first, first + 8)
                        .map((row, offset) => renderRow(row, first + offset))}
                    </div>
                  </div>
                );
              })}

          {pluses.map((plus) => (
            <div
              key={`plus-${plus.index}`}
              className="lp-plus-wrap"
              style={{ left: plus.x, top: plus.y }}
            >
              <button
                type="button"
                className="lp-plus"
                aria-label="أضف محطة هون"
                aria-expanded={adding === plus.index}
                disabled={busy}
                onClick={() => setAdding(adding === plus.index ? null : plus.index)}
              >
                <Plus size={18} strokeWidth={2.6} />
              </button>
              {adding === plus.index && (
                <div className="lp-add" role="menu">
                  {NEW_STOPS.map((kind) => {
                    const Icon = LOOK[kind].Icon;
                    return (
                      <button
                        key={kind}
                        type="button"
                        role="menuitem"
                        onClick={() => void add(kind, plus.index)}
                        style={{
                          ["--c" as string]: LOOK[kind].color,
                          ["--soft" as string]: LOOK[kind].soft,
                        }}
                      >
                        <span>
                          <Icon size={18} />
                        </span>
                        {kind === "unit"
                          ? "بداية وحدة"
                          : kind === "quiz"
                            ? "أسئلة من Lecture Lab"
                            : kind === "clips"
                              ? "أفلام وGIF"
                              : kind === "words"
                                ? "كلمات ومعاني"
                                : kind === "resources"
                                  ? "ملفات وروابط"
                                  : `خط نهاية ${pageLevel}`}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {lessons && !error && (previousLevel || followingLevel) && (
        <nav
          aria-label={lt("مستويات الدروس", "Lesson levels")}
          className="mx-auto my-6 flex max-w-md flex-wrap justify-between gap-3 px-4 pb-8"
        >
          {previousLevel && (
            <button
              type="button"
              disabled={busy}
              className="lp-prev"
              onClick={() => showLevel(previousLevel)}
            >
              {lt(`ارجع إلى ${previousLevel}`, `Back to ${previousLevel}`)}
            </button>
          )}
          {followingLevel &&
            (!unitMode || !nextUnit) &&
            ((isAdmin || hasFollowingContent) && followingOpen ? (
              <button
                type="button"
                disabled={busy}
                className="lp-next"
                onClick={() => showLevel(followingLevel)}
              >
                {lt(`انتقل إلى ${followingLevel}`, `Go to ${followingLevel}`)}
                <ForwardArrow size={17} />
              </button>
            ) : hasFollowingContent ? (
              <span className="text-sm text-[var(--pp-muted)]">
                {lt(
                  `خلّص ${pageLevel} عشان يفتح ${followingLevel}`,
                  `Finish ${pageLevel} to open ${followingLevel}`,
                )}
              </span>
            ) : (
              <span className="text-sm text-[var(--pp-muted)]">
                {lt(`المستوى ${followingLevel} · قريبًا`, `Level ${followingLevel} · coming soon`)}
              </span>
            ))}
        </nav>
      )}
      {hint && (
        <p
          className="fixed inset-x-4 bottom-28 z-30 mx-auto max-w-sm rounded-lg bg-[var(--pp-ink)] px-4 py-3 text-center text-[15px] font-semibold text-white"
          onClick={() => setHint("")}
        >
          {hint}
        </p>
      )}

      {bar && !editing && (
        <div className="lp-bottom fixed inset-x-0 bottom-0 z-20 px-4 py-3">
          <div className="mx-auto flex max-w-md items-center justify-between gap-4">
            <div className="min-w-0 text-right">
              <p className="text-[11.5px] font-semibold text-[var(--pp-muted)]">{bar.label}</p>
              <p className="truncate text-[14px] font-semibold">{bar.title}</p>
            </div>
            <button type="button" onClick={bar.go} className="lp-go shrink-0">
              {lt("متابعة", "Continue")}
              <ForwardArrow size={17} />
            </button>
          </div>
        </div>
      )}

      {unitMode && away && current && pageHasCurrent && (
        <button
          type="button"
          className="lp-back-to"
          onClick={() =>
            board.current?.querySelector('[data-state="current"]')?.scrollIntoView({
              block: "center",
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "auto"
                : "smooth",
            })
          }
        >
          {away === "up" ? (
            <ArrowUp size={18} aria-hidden="true" />
          ) : (
            <ArrowDown size={18} aria-hidden="true" />
          )}
          {lt("ارجع لدرسك", "Back to your lesson")}
        </button>
      )}

      {party && (
        <UnitCelebration
          unit={party}
          next={partyIndex >= 0 ? (units[partyIndex + 1] ?? null) : null}
          level={pageLevel}
          following={followingLevel && hasFollowingContent && followingOpen ? followingLevel : null}
          onNext={() => {
            setParty(null);
            goUnit(partyIndex + 1);
          }}
          onLevel={(level) => {
            setParty(null);
            showLevel(level);
          }}
          onClose={() => setParty(null)}
        />
      )}

      {guideUnit && (
        <UnitGuide
          unit={guideUnit}
          level={pageLevel}
          lessons={allRows
            .slice(guideUnit.start, guideUnit.end)
            .flatMap((r) => (r.type === "node" && r.node.type === "lesson" ? [r.node.lesson] : []))}
          stateOf={stateOf}
          onClose={() => setGuideUnit(null)}
        />
      )}

      {isAdmin && content && (
        <Suspense
          fallback={
            <p
              className={`fixed inset-y-0 right-0 z-50 grid w-full place-items-center border-l border-[var(--pp-line)] bg-white text-[var(--pp-ink)] ${content.item?.kind === "exercises" ? "" : "min-[1100px]:w-[58vw]"}`}
              role="status"
            >
              تحميل إدارة المحتوى…
            </p>
          }
        >
          <PathContentPanel
            request={content}
            language={language}
            items={items}
            onClose={() => setContent(null)}
            onReload={onReload}
          />
        </Suspense>
      )}
      {sheet && (
        <PathStopSheet
          item={sheet}
          admin={isAdmin && (sheet.kind !== "exercises" || editing)}
          color={LOOK[exerciseMode(sheet) ?? sheet.kind].color}
          onClose={() => setSheet(null)}
          onChanged={onReload}
        />
      )}
    </main>
  );
}

function finishLine(count: LevelCount | undefined, learner = false) {
  if (!count || count.lessons === 0) return lt("خط النهاية", "Finish line");
  if (count.done >= count.lessons) return lt("خلّصت المستوى", "Level done");
  // Learners are not told how many lessons a level holds.
  return learner ? lt("خط النهاية", "Finish line") : `${count.done} من ${count.lessons} دروس`;
}

/** The finish line drawn after a level's last lesson (when the admin placed none of their own). */
function FinishStop({
  level,
  count,
  x,
  top,
  index,
  onOpen,
  learner = false,
}: {
  level: Level;
  count: LevelCount;
  x: number;
  top: number;
  index: number;
  onOpen: () => void;
  learner?: boolean;
}) {
  const finished = count.lessons > 0 && count.done >= count.lessons;
  const look = LOOK.finish;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="lp-node lp-finish"
      data-finished={finished ? "" : undefined}
      style={{
        ["--x" as string]: `${x - 85}px`,
        ["--y" as string]: `${top}px`,
        ["--i" as string]: index,
        ["--c" as string]: look.color,
        ["--soft" as string]: look.soft,
      }}
      aria-label={`${lt(`نهاية المستوى ${level}`, `End of level ${level}`)} — ${finishLine(count, learner)}`}
    >
      <span className="block" style={{ height: NODE_TOP - 4 }} aria-hidden="true" />
      <span className="lp-disc" data-art="finish" style={{ width: NODE, height: NODE }}>
        <PathStopArt kind="finish" mood={stopMood({ finished })} level={level} />
        <span className="lp-pill">{wordOf(look)}</span>
      </span>
      <span className="lp-title">{lt(`نهاية ${level}`, `End of ${level}`)}</span>
      <span className="lp-sub">{finishLine(count, learner)}</span>
    </button>
  );
}

/** A level's banner on the road, or the «coming soon» one after the last level. */
const LEVEL_NAME: Partial<Record<Level, string>> = {
  A1: "مبتدئ · A1",
  A2: "أساسي · A2",
  B1: "متوسط · B1",
  B2: "فوق المتوسط · B2",
  C1: "متقدّم · C1",
  C2: "متمكّن · C2",
};

const LEVEL_NAME_EN: Partial<Record<Level, string>> = {
  A1: "Beginner · A1",
  A2: "Elementary · A2",
  B1: "Intermediate · B1",
  B2: "Upper intermediate · B2",
  C1: "Advanced · C1",
  C2: "Proficient · C2",
};

/** What a learner can do at the end of each level (after the CEFR descriptions), in plain words. */
const LEVEL_CAN: Partial<Record<Level, string>> = {
  A1: "بآخرها بتعرّف عن حالك، وبتسأل وبتجاوب عن أشياء بسيطة متل الأكل والمكان.",
  A2: "بآخرها بتحكي عن يومك وعيلتك وشغلك، وبتدبّر حالك بالسفر والتسوّق.",
  B1: "بآخرها بتحكي عن تجاربك وخططك، وبتفهم الفكرة الرئيسية بالحكي الواضح.",
  B2: "بآخرها بتناقش وبتدافع عن رأيك، وبتفهم معظم الأفلام والأخبار.",
  C1: "بآخرها بتحكي بطلاقة عن مواضيع معقّدة بالشغل والدراسة.",
  C2: "بآخرها بتفهم تقريباً كل شي بتسمعه أو بتقرأه، وبتعبّر بدقة.",
};

const LEVEL_CAN_EN: Partial<Record<Level, string>> = {
  A1: "By the end you can introduce yourself and ask and answer about simple things like food and places.",
  A2: "By the end you can talk about your day, family and work, and get by when travelling and shopping.",
  B1: "By the end you can talk about your experiences and plans, and follow the main point of clear speech.",
  B2: "By the end you can discuss and defend your view, and follow most films and news.",
  C1: "By the end you can speak fluently about complex topics at work and in study.",
  C2: "By the end you understand almost everything you hear or read, and say things precisely.",
};

function LevelBanner({
  row,
  top,
  index,
  editing,
  startLevel,
  lowest,
  onStart,
  learner = false,
}: {
  row: Extract<LevelRow<unknown>, { type: "banner" }>;
  top: number;
  index: number;
  editing: boolean;
  startLevel: Level | null;
  lowest: number;
  onStart: (level: Level | null) => void;
  /** Learners see what the level lets them do, never how many lessons it holds. */
  learner?: boolean;
}) {
  const rank = levelRank(row.level);
  const startedHere = startLevel === row.level && rank > lowest;
  const canStart = !editing && rank > lowest && !startedHere && row.count.done < row.count.lessons;
  const canReset =
    !editing && rank === lowest && startLevel !== null && levelRank(startLevel) > lowest;
  return (
    <div className="lp-level" style={{ top: top + 12, ["--i" as string]: index }}>
      <span className="lp-level-chip" dir="ltr">
        {row.level}
      </span>
      <span className="min-w-0 flex-1">
        <span className="lp-level-name">
          {lt(LEVEL_NAME[row.level] ?? "", LEVEL_NAME_EN[row.level] ?? "") ||
            lt(`المستوى ${row.level}`, `Level ${row.level}`)}
        </span>
        <span className="lp-level-sub">
          {learner
            ? lt(LEVEL_CAN[row.level] ?? "", LEVEL_CAN_EN[row.level] ?? "")
            : `${row.count.done} من ${row.count.lessons} دروس`}
          {startedHere ? lt(" · بدأت من هون", " · you started here") : ""}
        </span>
        {!learner && row.count.lessons > 0 && (
          <span className="lp-level-bar" aria-hidden="true">
            <span style={{ width: `${(row.count.done / row.count.lessons) * 100}%` }} />
          </span>
        )}
      </span>
      {canStart && (
        <button type="button" className="lp-level-go" onClick={() => onStart(row.level)}>
          {lt("ابدأ من هون", "Start here")}
        </button>
      )}
      {canReset && (
        <button type="button" className="lp-level-go" onClick={() => onStart(null)}>
          {lt("ابدأ من الأول", "Start from the beginning")}
        </button>
      )}
    </div>
  );
}

/** «1–3»: a range of unit numbers, kept left-to-right inside Arabic text. */
function UnitRange({ from, to }: { from: PathUnit; to: PathUnit }) {
  return (
    <bdi dir="ltr" className="lp-range">
      {from.number === to.number ? from.number : `${from.number}–${to.number}`}
    </bdi>
  );
}

/** A unit's heading on the road: its number, name and progress, and its guide. */
function UnitHeading({
  unit,
  top,
  index,
  open,
  onGuide,
}: {
  unit: PathUnit;
  top: number;
  index: number;
  open: boolean;
  onGuide?: () => void;
}) {
  const done = unit.lessons > 0 && unitDone(unit);
  return (
    <div
      className="lp-unit-head"
      data-unit={unit.key}
      data-state={!open ? "locked" : done ? "done" : unit.current ? "current" : "open"}
      style={{ top: top + 16, ["--i" as string]: index }}
    >
      <span className="lp-unit-num" data-done={done ? "" : undefined} dir="ltr">
        {done ? <Check size={18} strokeWidth={3} aria-hidden="true" /> : unit.number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="lp-unit-kicker">
          {lt(`الوحدة ${unit.number}`, `Unit ${unit.number}`)}
          {unit.lessons > 0 && open && (
            <>
              {" · "}
              {done
                ? lt("خلصت", "done")
                : lt(`${unit.done} من ${unit.lessons}`, `${unit.done} of ${unit.lessons}`)}
            </>
          )}
        </span>
        <span className="lp-unit-name">
          {unit.title ?? (open ? lt("كمّل على الطريق", "Keep going") : lt("بعدين", "Later"))}
        </span>
        {unit.lessons > 0 && open && (
          <span className="lp-unit-bar" aria-hidden="true">
            <span style={{ width: `${(unit.done / unit.lessons) * 100}%` }} />
          </span>
        )}
      </span>
      {!open ? (
        <Lock
          size={16}
          className="shrink-0 text-[var(--pp-muted)]"
          aria-label={lt("مقفولة", "Locked")}
        />
      ) : (
        onGuide && (
          <button
            type="button"
            className="lp-unit-guide"
            onClick={onGuide}
            aria-label={lt(`دليل الوحدة ${unit.number}`, `Unit ${unit.number} guide`)}
          >
            <BookOpenText size={17} aria-hidden="true" />
          </button>
        )
      )}
    </div>
  );
}

/**
 * The next page of units, at the end of the road: closed (a few faint stops behind a dashed card),
 * or open (a black card with the way on). Never says how many lessons it holds.
 */
function UnitGate({
  unit,
  last,
  open,
  top,
  index,
  onOpen,
}: {
  unit: PathUnit;
  /** The last unit on that page. */
  last: PathUnit;
  open: boolean;
  top: number;
  index: number;
  onOpen: () => void;
}) {
  const many = last.number !== unit.number;
  return (
    <div
      className="lp-gate"
      data-open={open ? "" : undefined}
      style={{ top: top + 24, ["--i" as string]: index }}
    >
      <span className="lp-gate-ghosts" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="lp-gate-icon" aria-hidden="true">
        {open ? <Sparkles size={20} /> : <Lock size={18} />}
      </span>
      <span className="lp-gate-kicker">
        {many ? lt("الوحدات", "Units") : lt("الوحدة", "Unit")} <UnitRange from={unit} to={last} />
      </span>
      <span className="lp-gate-title">
        {unit.title ?? (open ? lt("جاهزة إلك", "Ready for you") : lt("الوحدة الجاية", "Next unit"))}
      </span>
      {open ? (
        <button type="button" className="lp-gate-go" onClick={onOpen}>
          {many
            ? lt("افتح الصفحة الجاية", "Open the next page")
            : lt(`افتح الوحدة ${unit.number}`, `Open unit ${unit.number}`)}
          <ForwardArrow size={17} />
        </button>
      ) : (
        <span className="lp-gate-note">
          {lt("بتنفتح لما تخلّص الوحدات اللي فوق", "Opens when you finish the units above")}
        </span>
      )}
    </div>
  );
}

/** The moment a unit is finished: Uzywa's cube, a few sparks, and the way on. */
function UnitCelebration({
  unit,
  next,
  level,
  following,
  onNext,
  onLevel,
  onClose,
}: {
  unit: PathUnit;
  next: PathUnit | null;
  level: Level;
  following: Level | null;
  onNext: () => void;
  onLevel: (level: Level) => void;
  onClose: () => void;
}) {
  const cube = useRef({ input: 0, output: 0 });
  const primary = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Once, when it appears: the sound, the focus, and Escape to close.
  useEffect(() => {
    confirmSound();
    primary.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const levelDone = !next;
  return (
    <div className="lp-party" role="dialog" aria-modal="true" aria-labelledby="lp-party-title">
      <div className="lp-party-card">
        <span className="lp-party-burst" aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i
              key={i}
              style={{ ["--a" as string]: `${(i * 360) / 14}deg`, ["--d" as string]: i }}
            />
          ))}
        </span>
        <span className="lp-party-cube" aria-hidden="true">
          <RitaCube levelsRef={cube} mode="speaking" label="" />
        </span>
        <p className="lp-party-kicker">
          {levelDone
            ? lt(`المستوى ${level}`, `Level ${level}`)
            : lt(`الوحدة ${unit.number}`, `Unit ${unit.number}`)}
          {unit.title ? ` · ${unit.title}` : ""}
        </p>
        <h2 id="lp-party-title" className="lp-party-title">
          {levelDone
            ? lt(`خلّصت ${level}!`, `You finished ${level}!`)
            : lt("خلّصت الوحدة!", "Unit done!")}
        </h2>
        <p className="lp-party-lead">
          {next
            ? lt(
                `الوحدة ${next.number} صارت مفتوحة إلك.`,
                `Unit ${next.number} is open for you now.`,
              )
            : following
              ? lt(`المستوى ${following} مستنّيك.`, `Level ${following} is waiting for you.`)
              : lt(
                  "برافو! كمّل على هالطريق كل يوم شوي.",
                  "Well done! Keep going a little every day.",
                )}
        </p>
        <div className="lp-party-actions">
          {next ? (
            <button ref={primary} type="button" className="lp-continue" onClick={onNext}>
              {lt(`افتح الوحدة ${next.number}`, `Open unit ${next.number}`)}
              <ForwardArrow size={18} />
            </button>
          ) : following ? (
            <button
              ref={primary}
              type="button"
              className="lp-continue"
              onClick={() => onLevel(following)}
            >
              {lt(`انتقل إلى ${following}`, `Go to ${following}`)}
              <ForwardArrow size={18} />
            </button>
          ) : null}
          <button type="button" className="lp-party-later" onClick={onClose}>
            {next || following ? lt("بعدين", "Later") : lt("تمام", "OK")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The unit's guide: what each of its lessons teaches (their goals), before or after taking them. */
function UnitGuide({
  unit,
  level,
  lessons,
  stateOf,
  onClose,
}: {
  unit: PathUnit;
  level: Level;
  lessons: PathLesson[];
  stateOf: (lesson: PathLesson) => ViewState;
  onClose: () => void;
}) {
  const preview = useServerFn(getLessonPreview);
  const [goals, setGoals] = useState<Record<string, LessonPreview["lesson"]["objectives"] | null>>(
    {},
  );
  const close = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    let live = true;
    for (const lesson of lessons) {
      preview({ data: { lessonId: lesson.id } })
        .then((found) => {
          if (live) setGoals((old) => ({ ...old, [lesson.id]: found.lesson.objectives }));
        })
        .catch(() => {
          if (live) setGoals((old) => ({ ...old, [lesson.id]: null }));
        });
    }
    return () => {
      live = false;
    };
    // The unit's lessons are fixed while the guide is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="lp-guide-back" onClick={onClose}>
      <aside
        className="lp-guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lp-guide-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="lp-guide-head">
          <div className="min-w-0">
            <p className="lp-guide-kicker">
              {level} · {lt(`الوحدة ${unit.number}`, `Unit ${unit.number}`)}
            </p>
            <h2 id="lp-guide-title" className="lp-guide-title">
              {unit.title ?? lt(`دليل الوحدة ${unit.number}`, `Unit ${unit.number} guide`)}
            </h2>
          </div>
          <button
            ref={close}
            type="button"
            className="lp-guide-x"
            aria-label={lt("سكّر الدليل", "Close the guide")}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <p className="lp-guide-lead">
          {LEVEL_CAN[level]
            ? lt(`المستوى ${level}: ${LEVEL_CAN[level]}`, `Level ${level}: ${LEVEL_CAN_EN[level]}`)
            : lt("شو رح تتعلّم بهالوحدة.", "What you'll learn in this unit.")}
        </p>
        <ol className="lp-guide-list">
          {lessons.map((lesson, index) => {
            const state = stateOf(lesson);
            const list = goals[lesson.id];
            return (
              <li key={lesson.id} data-state={state}>
                <span className="lp-guide-num" aria-hidden="true">
                  {state === "done" ? <Check size={15} strokeWidth={3} /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="lp-guide-lesson" dir="auto">
                    {lesson.title || lesson.title_ar}
                  </p>
                  <p className="lp-guide-meta">
                    {lesson.kind === "vocabulary" ? lt("كلمات", "Words") : lt("قواعد", "Grammar")}
                    {state === "done"
                      ? lt(" · خلصته", " · done")
                      : state === "current"
                        ? lt(" · إنت هون", " · you're here")
                        : ""}
                  </p>
                  {list === undefined ? (
                    <p className="lp-guide-wait">
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />{" "}
                      {lt("عم بجيب أهداف الدرس…", "Getting the lesson's goals…")}
                    </p>
                  ) : list && list.length > 0 ? (
                    <ul className="lp-guide-goals">
                      {list.map((goal) => (
                        <li key={goal.id} dir="auto">
                          {lt(goal.text_ar || goal.text, goal.text || goal.text_ar)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
}
