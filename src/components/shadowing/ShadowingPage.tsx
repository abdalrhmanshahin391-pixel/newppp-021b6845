import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { askForMicrophone, canHear } from "@/components/repeat/repeat-voice";
import { useActiveLanguage, useLanguageResolved } from "@/lib/language-scope";
import {
  isShadowLang,
  once,
  shadowItems,
  unsaid,
  type ShadowItem,
  type ShadowLang,
} from "@/lib/shadowing/cards";
import {
  dayOf,
  markAfter,
  pickSession,
  standing,
  type Kind,
  type Mark,
  type Marks,
  type Outcome,
} from "@/lib/shadowing/progress";
import { readMarks, readSets, saveMark, saveSet } from "@/lib/shadowing/progress-store";
import {
  BY_HAND,
  EACH,
  finish,
  HEARD,
  isFinished,
  isTicked,
  madeAt,
  newSet,
  nextOf,
  SAID,
  sessionsOf,
  setName,
  shortKey,
  started,
  tickedIn,
  withNew,
  type CardSet,
} from "@/lib/shadowing/sets";
import { readCards, useCardsVersion } from "@/lib/use-flashcards";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { wakeAudio } from "@/lib/voice/audio";
import { peekVoice, prepareVoice } from "@/lib/voice/free-voice";
import { useLettersOf } from "./CardText";
import { End } from "./End";
import { ListenPlayer, type QueueItem } from "./ListenPlayer";
import { cardsFrom, fromOf, idOf, subsFrom, ticksOf } from "./picks";
import { PickSheet, type KeptPick } from "./PickSheet";
import { ReadyCard, type PartId, type ReadyPart } from "./ReadyCard";
import type { SubjectGroup } from "./ShadowPicker";
import { CardsSheet } from "./CardsSheet";
import { cardsIn, sessionsCount } from "./count";
import { ShadowSession, type ShadowResult } from "./ShadowSession";
import { SubjectList } from "./SubjectList";
import "./shadowing.css";

type Lang = "en" | "ar";
/** `part`: which session of which set it is, so that finishing it is written down there. */
type Part = { set: string; n: number };
type Open =
  | { way: "speak"; id: number; scope: string; items: ShadowItem[]; part?: Part }
  | { way: "listen"; id: number; scope: string; items: QueueItem[]; part?: Part };
/** What is on the stage: a kept set, or a pick that is kept once it is started. */
type Choice = { id: string } | { from: string[]; kind: Kind };
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** A pick that nothing was started from yet. */
const DRAFT = "draft";

/** What was ticked last time, by learning language. */
const pickKey = (deck: string) => `uzywa-shadowing-pick:${deck}`;
function readPick(deck: string): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(pickKey(deck)) ?? "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

/**
 * Shadowing: the flashcards page's other half, the same cards out loud. It is the same page too: the
 * subjects one under another, and beside them a card with what is ready and two buttons. A session
 * then takes the whole screen, in the dark, with the sentence alone.
 */
export function ShadowingPage({
  subject,
  sub,
  set: setId,
}: {
  subject?: string;
  sub?: string;
  set?: string;
}) {
  const lang = useUiLanguage();
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const active = useActiveLanguage();
  const resolved = useLanguageResolved();
  const deck: ShadowLang | null = !active ? "en" : isShadowLang(active) ? active : null;
  useLettersOf(deck);
  // Known once the page is open: whether this browser can hear the learner in this language.
  const [hears, setHears] = useState(true);
  useEffect(() => setHears(!deck || deck === "de" || deck === "en" || canHear(deck)), [deck]);
  const study = useStudySubjects();
  const version = useCardsVersion();
  const [ready, setReady] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  /** Null until the learner chooses: then it is what they used last. */
  const [choice, setChoice] = useState<Choice | null>(setId ? { id: setId } : null);
  const [lastPick, setLastPick] = useState<Set<string>>(new Set());
  /** The page on the stage, when the learner turned to one. */
  const [turned, setTurned] = useState<PartId | null>(null);
  const [sheet, setSheet] = useState<null | "pick" | "cards">(null);
  const [sets, setSets] = useState<CardSet[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [ended, setEnded] = useState<{ results: ShadowResult[]; seconds: number } | null>(null);
  const [problem, setProblem] = useState<null | "blocked" | "deaf">(null);
  const [starting, setStarting] = useState(false);
  const today = dayOf(new Date());

  const subjects: SubjectGroup[] = useMemo(() => {
    void version;
    if (!deck) return [];
    return study.subjects
      .map((group) => {
        const cards = group.subs.map((one) => readCards(group.name, one.name));
        const subs = group.subs
          .map((one, i) => ({
            id: idOf(group.name, one.name),
            name: one.name,
            items: shadowItems(cards[i], deck),
          }))
          .filter((one) => one.items.length);
        return {
          name: group.name,
          subs,
          items: once(subs.flatMap((one) => one.items)),
          unsaid: cards.reduce((n, list) => n + unsaid(list, deck), 0),
        };
      })
      .filter((group) => group.items.length);
  }, [study.subjects, deck, version]);

  // The board and the marks live on the device: read once it is known whose language is on, and
  // again when the account's copy arrives.
  useEffect(() => {
    if (!resolved) return;
    const read = () => {
      setMarks(readMarks());
      setSets(readSets());
    };
    read();
    setLastPick(readPick(deck ?? ""));
    setOpen(null);
    setEnded(null);
    setReady(true);
    window.addEventListener("rita-cloud-sync", read);
    return () => window.removeEventListener("rita-cloud-sync", read);
  }, [resolved, deck]);
  // Another address (the browser's own Back, too) is another choice.
  useEffect(() => {
    setChoice(setId ? { id: setId } : null);
    setTurned(null);
    setOpen(null);
    setEnded(null);
    setProblem(null);
  }, [setId]);
  // Coming from a subject or a sub-subject of the flashcards page: that is what is on the stage.
  const met = useRef(false);
  const [came, setCame] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || met.current || !subject) return;
    const group = subjects.find((one) => one.name === subject);
    if (!group) return;
    met.current = true;
    setCame(group.name);
    const one = group.subs.find((inside) => inside.name === sub);
    setChoice({ from: [one && group.subs.length > 1 ? one.id : group.name], kind: "mix" });
  }, [ready, subject, sub, subjects]);

  const board = useMemo(
    () => new Map(cardsFrom(subjects).map((item) => [shortKey(item.key), item])),
    [subjects],
  );
  const kinds: Record<Kind, string> = {
    mix: t("All", "الكل"),
    hard: t("Hard", "الصعبة"),
    due: t("To review", "للمراجعة"),
    new: t("New", "جديدة"),
  };
  const nameOf = (picked: string[], of: Kind) => {
    const names = picked.map((one) => one.replace("\n", " · ")).join(t(", ", "، "));
    return (of === "mix" ? "" : `${kinds[of]}: `) + (names || t("All subjects", "كل المواد"));
  };
  /** The name in two parts: the big one, and where it is from. */
  const titleOf = (picked: string[], of: Kind): { title: string; under: string } => {
    const kindName = of === "mix" ? "" : kinds[of];
    const under = (text: string) => [kindName, text].filter(Boolean).join(t(", ", "، "));
    if (!picked.length) return { title: t("All your cards", "كل كروتك"), under: under("") };
    const [first, ...more] = picked;
    const [group, one] = first.split("\n");
    if (more.length)
      return {
        title: t(`${one ?? group} and ${more.length} more`, `${one ?? group} و${more.length} كمان`),
        under: under(""),
      };
    return one ? { title: one, under: under(group) } : { title: group, under: under("") };
  };
  const ofKind = (items: QueueItem[], of: Kind) =>
    of === "mix" ? items : items.filter((item) => standing(marks[item.key], today) === of);

  /** The pick on the stage: the kept one with the cards added since, or a new one, kept once started. */
  const stage = useMemo((): { set: CardSet; instead?: string } | null => {
    if (!subjects.length) return null;
    const grown = (kept: CardSet) =>
      kept.kind === "mix" ? withNew(kept, cardsFrom(subsFrom(kept.from, subjects))) : kept;
    const alive = (kept: CardSet) => sessionsOf(kept, board).length > 0;
    const wanted = choice && "id" in choice ? sets.find((one) => one.id === choice.id) : undefined;
    if (wanted && alive(wanted)) return { set: grown(wanted) };
    const last = sets.find(alive);
    if (last && (!choice || "id" in choice)) return { set: grown(last) };
    const { from, kind } =
      choice && "from" in choice
        ? choice
        : { from: fromOf(lastPick, subjects), kind: "mix" as const };
    const kept = sets.find((one) => one.kind === kind && one.from.join("\t") === from.join("\t"));
    const items = ofKind(cardsFrom(subsFrom(from, subjects)), kind);
    // "Hard" and the like are other cards every time, so a finished one starts anew.
    const over = kept && kind !== "mix" && !nextOf(sessionsOf(kept, board), marks);
    if (kept && alive(kept) && !(over && items.length)) return { set: grown(kept) };
    return { set: newSet(DRAFT, kind, from, items, 0), instead: kept?.id };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ofKind` reads `marks` and `today`
  }, [subjects, board, sets, choice, lastPick, marks, today]);
  const set = stage?.set;
  const sessions = useMemo(() => (set ? sessionsOf(set, board) : []), [set, board]);

  /** Keeps the pick on the stage, as it is there; `n`: with this session started now. */
  const keepStage = (n?: number): CardSet | null => {
    if (!stage) return null;
    const now = Date.now();
    const kept: CardSet = {
      ...stage.set,
      id: stage.set.id === DRAFT ? setName(now) : stage.set.id,
      used: now,
    };
    const next = n === undefined ? kept : started(kept, n, now);
    setSets(saveSet(next, stage.instead));
    setChoice({ id: next.id });
    return next;
  };
  const startPart = (n?: number): Part | undefined => {
    const kept = n === undefined ? null : keepStage(n);
    return kept && n !== undefined ? { set: kept.id, n } : undefined;
  };
  /** A session fills the screen; after it the list is where it was. */
  const scrolled = useRef(0);
  const begin = (next: Open) => {
    scrolled.current = window.scrollY;
    setCame(null);
    setOpen(next);
  };
  useLayout(() => {
    if (!open && scrolled.current) window.scrollTo({ top: scrolled.current });
  }, [open]);
  const listen = (items: QueueItem[], name: string, n?: number) => {
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    void prepareVoice(items[0].text, items[0].lang);
    setProblem(null);
    setEnded(null);
    setSheet(null);
    begin({ way: "listen", id: Date.now(), scope: name, items, part: startPart(n) });
  };
  const speak = async (items: ShadowItem[], name: string, n?: number) => {
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    if (!canHear(items[0].lang)) {
      setProblem("deaf");
      setSheet(null);
      return;
    }
    setStarting(true);
    items.slice(0, 2).forEach((item) => void prepareVoice(item.text, item.lang));
    const allowed = await askForMicrophone();
    setStarting(false);
    if (!allowed) {
      setProblem("blocked");
      setSheet(null);
      return;
    }
    setProblem(null);
    setEnded(null);
    setSheet(null);
    begin({ way: "speak", id: Date.now(), scope: name, items, part: startPart(n) });
  };

  const onOutcome = useCallback((item: ShadowItem, outcome: Outcome) => {
    const mark = markAfter(readMarks()[item.key], outcome, dayOf(new Date()));
    if (mark) setMarks(saveMark(item.key, mark));
  }, []);
  /** Ticks taken off by hand in this visit, or put on: a second tap brings back what was there. */
  const before = useRef(new Map<string, Mark | null>());
  const onTick = useCallback((item: ShadowItem, on: boolean) => {
    const mark = readMarks()[item.key];
    const old = before.current.get(item.key);
    before.current.set(item.key, mark ?? null);
    const next = on
      ? old && isTicked(old)
        ? old
        : markAfter(mark, "mine", dayOf(new Date()))
      : old && !isTicked(old)
        ? old
        : null;
    setMarks(saveMark(item.key, next));
  }, []);

  const savePick = (next: Set<string>) => {
    setLastPick(next);
    try {
      localStorage.setItem(pickKey(deck ?? ""), JSON.stringify([...next]));
    } catch {
      /* full or blocked: it is only a convenience */
    }
  };
  const finishPart = ({ set, n }: Part, how: number, on = true) => {
    const kept = readSets().find((one) => one.id === set);
    if (kept) setSets(saveSet(finish(kept, n, how, on)));
  };

  // The page on the stage: the one the learner turned to, or the first that is not finished.
  const name = set ? nameOf(set.from, set.kind) : "";
  const all = useMemo(() => sessions.flatMap((one) => one.items), [sessions]);
  const again = useMemo(
    () =>
      pickSession(
        all.filter((item) => ["hard", "due"].includes(standing(marks[item.key], today))),
        marks,
        "mix",
        EACH,
        today,
      ) as QueueItem[],
    [all, marks, today],
  );
  const pages: ReadyPart[] = [
    ...(again.length ? [{ id: "review" as const, items: again, done: false }] : []),
    ...sessions.map((one) => ({ id: one.n, items: one.items, done: isFinished(one, marks) })),
  ];
  const page =
    pages.find((one) => one.id === turned) ??
    pages.find((one) => one.id === (nextOf(sessions, marks) ?? sessions[0])?.n);
  const session = sessions.find((one) => one.n === page?.id) ?? null;
  // The first card is here before "Listen" is tapped, so it sounds at once.
  const first = page?.items[0];
  useEffect(() => {
    if (!first) return;
    const id = window.setTimeout(() => void peekVoice(first.text, first.lang), 400);
    return () => window.clearTimeout(id);
  }, [first]);

  const nameOfPage = (id: PartId) =>
    `${id === "review" ? t("Review", "مراجعة") : t(`Session ${id + 1}`, `الجلسة ${id + 1}`)} · ${name}`;
  const choose = (next: Choice) => {
    setChoice(next);
    setTurned(null);
    setProblem(null);
    setSheet(null);
  };

  if (open?.way === "listen") {
    return (
      <ListenPlayer
        key={open.id}
        lang={lang}
        scope={open.scope}
        items={open.items}
        marks={marks}
        onTick={onTick}
        onEnded={(more) => {
          if (!open.part) return;
          finishPart(open.part, HEARD);
          setTurned(null);
          if (!more) setOpen(null); // back to the pages, with the next one on the stage
        }}
        onQuit={() => setOpen(null)}
      />
    );
  }
  if (open && !ended) {
    return (
      <ShadowSession
        key={open.id}
        lang={lang}
        scope={open.scope}
        items={open.items}
        onOutcome={onOutcome}
        onFinished={(results, seconds) => {
          if (open.part && results.some((one) => one.outcome !== "unheard")) {
            finishPart(open.part, SAID);
            setTurned(null);
          }
          setEnded({ results, seconds });
        }}
        onQuit={() => setOpen(null)}
      />
    );
  }
  if (open && ended) {
    const after = open.part && nextOf(sessions, marks);
    return (
      <div className="sh min-h-screen">
        <SiteHeader />
        <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          <End
            lang={lang}
            results={ended.results}
            seconds={ended.seconds}
            onAgain={(items) => void speak(items, open.scope)}
            next={
              after
                ? {
                    name: t(`On to session ${after.n + 1}`, `كمّل على الجلسة ${after.n + 1}`),
                    go: () => {
                      setTurned(after.n);
                      const left = after.items.filter((item) => !isTicked(marks[item.key]));
                      void speak(left, nameOfPage(after.n), after.n);
                    },
                  }
                : null
            }
            home={sessions.length > 1 ? t("Back to my subjects", "رجوع لموادي") : t("Done", "خلص")}
            onHome={() => {
              setOpen(null);
              setEnded(null);
            }}
          />
        </main>
      </div>
    );
  }

  const trouble =
    problem === "blocked"
      ? t(
          "Uzywa needs your microphone to hear you. Allow it for this site in the browser settings, then try again.",
          "Uzywa بدها المايك عشان تسمعك. اسمح للموقع يستخدم المايك من إعدادات المتصفح، وجرّب كمان مرة.",
        )
      : problem === "deaf"
        ? t(
            "This browser can't hear the microphone. Open Uzywa in Safari or Chrome.",
            "هاد المتصفح ما بيقدر يسمع المايك. افتح Uzywa على سفاري أو كروم.",
          )
        : null;

  // A single subject or sub-subject is on the list, as it was left. Only the other picks need a place.
  const kept: KeptPick[] = sets
    .filter((one) => one.kind !== "mix" || one.from.length !== 1)
    .flatMap((one) => {
      const parts = sessionsOf(one, board);
      const finished = parts.filter((part) => isFinished(part, marks)).length;
      if (!parts.length) return [];
      return [
        {
          id: one.id,
          name: nameOf(one.from, one.kind),
          state:
            finished === parts.length
              ? t("Finished", "خلصت")
              : parts.length === 1
                ? cardsIn(lang, parts[0].items.length)
                : t(
                    `${finished} of ${sessionsCount("en", parts.length)}`,
                    `${finished} من ${sessionsCount("ar", parts.length)}`,
                  ),
          items: parts.flatMap((part) => part.items),
        },
      ];
    });

  let body;
  if (!ready) {
    body = <div className="sh-wait" role="status" aria-label={t("Loading", "عم نحمّل")} />;
  } else if (!deck) {
    body = (
      <div className="sh-empty">
        <h2>{t("Not in this language yet", "لسا مش موجودة بهاللغة")}</h2>
        <p>
          {t(
            "Shadowing doesn't have a voice for this language yet. Switch your learning language from the menu to practise.",
            "الشادوينق لسا ما إله صوت لهاللغة. بدّل لغة التعلّم من القائمة عشان تتدرّب.",
          )}
        </p>
      </div>
    );
  } else if (!set || !page) {
    body = (
      <div className="sh-empty">
        <h2>{t("Your saved cards show up here", "كروتك المحفوظة بتطلع هون")}</h2>
        <p>
          {t(
            "Save words from a lesson, or add your own cards. Then come back and say them out loud.",
            "احفظ كلمات من أي درس، أو ضيف كروتك بنفسك، وارجع احكيها بصوتك.",
          )}
        </p>
        <Link to="/study" className="sh-go">
          {t("Open my flashcards", "افتح بطاقاتي")}
        </Link>
      </div>
    );
  } else {
    const { title, under } = titleOf(set.from, set.kind);
    const of = page.items.length;
    const ticked = tickedIn(page.items, marks);
    const left = page.items.filter((item) => !isTicked(marks[item.key]));
    const some = ticked > 0 && left.length > 0;
    const review = page.id === "review";
    const n = review ? undefined : (page.id as number);
    const where =
      n === undefined
        ? t("Review", "مراجعة")
        : sessions.length > 1
          ? t(`Session ${n + 1} of ${sessions.length}`, `الجلسة ${n + 1} من ${sessions.length}`)
          : "";
    const state = review
      ? t(
          `${cardsIn("en", of)} that were hard or are due today`,
          `${cardsIn("ar", of)} غلّبوك أو إجا وقتهم اليوم`,
        )
      : page.done
        ? t("finished, and yours to do again", "خلصتها، وبتقدر تعيدها أي وقت")
        : some
          ? t(`${left.length} of ${of} left`, `ضايل ${left.length} من ${of}`)
          : cardsIn(lang, of);
    const listenAll =
      sessions.length > 1
        ? {
            name: t(`Listen to all ${all.length}`, `اسمع الـ${all.length} ورا بعض`),
            go: () => listen(all, name),
          }
        : null;
    const [from, one] = set.from.length === 1 ? set.from[0].split("\n") : [];
    body = (
      <>
        <header className="sh-head">
          {/* The same cards, studied or said: each page names the other, and opens it at this subject. */}
          <Link to="/study" search={{ subject: from, sub: one }}>
            Flashcards
          </Link>
          <h1>Shadowing</h1>
        </header>
        {!sets.length && hears && (
          <p className="sh-hint">
            {t(
              "Hear a sentence and say it back. The line under a subject fills up as you say its cards right.",
              "اسمع الجملة وقولها وراه. الخط اللي تحت المادة بيتعبّى كل ما تحكي كروتها صح.",
            )}
          </p>
        )}
        <div className="sh-both">
          <SubjectList
            lang={lang}
            subjects={subjects}
            marks={marks}
            on={set.kind === "mix" && set.from.length === 1 ? set.from[0] : null}
            came={came}
            onPick={(picked) => choose({ from: [picked], kind: "mix" })}
            onSeveral={
              subjects.length > 1 || subjects[0].subs.length > 1
                ? () => setSheet("pick")
                : undefined
            }
          />
          <ReadyCard
            lang={lang}
            title={title}
            under={under}
            state={[where, state].filter(Boolean).join(" · ")}
            parts={pages}
            at={page.id}
            onTurn={setTurned}
            more={
              <>
                <button
                  type="button"
                  className="sh-link is-cards"
                  onClick={() => setSheet("cards")}
                >
                  {t("See the sentences", "شوف الجمل")}
                </button>
                {listenAll && (
                  <button type="button" className="sh-link is-all" onClick={listenAll.go}>
                    {listenAll.name}
                  </button>
                )}
              </>
            }
          >
            {trouble ? (
              <p className="sh-note" role="alert">
                {trouble}
              </p>
            ) : (
              !hears && (
                <p className="sh-note" data-calm>
                  {deck === "hy"
                    ? t(
                        "Armenian is for listening for now: iPads and iPhones can't check spoken Armenian yet. In the player, turn on “Time to say it” and say each card after the voice.",
                        "الأرميني للاستماع حاليًا: الآيباد والآيفون لسا ما بيقدروا يفحصوا نطقك بالأرميني. من المشغّل شغّل «وقت تقولها» واحكي كل كرت ورا الصوت.",
                      )
                    : t(
                        "This browser can't check what you say in this language. Open Uzywa in Safari or Chrome to speak, or listen here.",
                        "هاد المتصفح ما بيقدر يفحص نطقك بهاللغة. افتح Uzywa على سفاري أو كروم عشان تحكي، أو اسمع هون.",
                      )}
                </p>
              )
            )}
            <div className="sh-do">
              {hears && (
                <button
                  type="button"
                  className="sh-go is-speak"
                  disabled={starting}
                  onClick={() => void speak(some ? left : page.items, nameOfPage(page.id), n)}
                >
                  {starting ? t("One moment…", "لحظة…") : t("Speak", "احكي")}
                </button>
              )}
              <button
                type="button"
                className={hears ? "sh-go is-second is-listen" : "sh-go is-listen"}
                onClick={() => listen(page.items as QueueItem[], nameOfPage(page.id), n)}
              >
                {t("Listen", "اسمع")}
              </button>
            </div>
          </ReadyCard>
        </div>
        {sheet === "pick" && (
          <PickSheet
            lang={lang}
            subjects={subjects}
            picked={ticksOf(set.from, subjects)}
            kind={set.kind}
            kinds={kinds}
            marks={marks}
            today={today}
            kept={kept}
            onKept={(id) => choose({ id })}
            onReady={(ticked, kind) => {
              savePick(ticked);
              choose({ from: fromOf(ticked, subjects), kind });
            }}
            onClose={() => setSheet(null)}
          />
        )}
        {sheet === "cards" && (
          <CardsSheet
            lang={lang}
            speaks={hears}
            name={n === undefined ? where : t(`Session ${n + 1}`, `الجلسة ${n + 1}`)}
            made={madeAt(set)}
            session={session}
            items={page.items}
            marks={marks}
            starting={starting}
            onTick={onTick}
            listenAll={listenAll}
            onSpeakAll={() => void speak(page.items, nameOfPage(page.id), n)}
            onFinish={(on) => {
              if (n === undefined) return;
              const part = { set: set.id === DRAFT ? (keepStage()?.id ?? "") : set.id, n };
              setTurned(n); // it stays on the stage, so that it can be taken back
              finishPart(part, on ? BY_HAND : HEARD | SAID | BY_HAND, on);
            }}
            onClose={() => setSheet(null)}
          />
        )}
      </>
    );
  }

  return (
    <div className="sh min-h-screen">
      <SiteHeader />
      <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        {body}
      </main>
    </div>
  );
}
