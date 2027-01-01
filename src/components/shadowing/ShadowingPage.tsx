import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AudioLines, Headphones, Layers, Mic } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { SplashField } from "@/components/language/SplashField";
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
  tally,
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
  withNew,
  type CardSet,
} from "@/lib/shadowing/sets";
import { hasName, soundName, soundTip } from "@/lib/shadowing/tips";
import { readCards, useCardsVersion } from "@/lib/use-flashcards";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { wakeAudio } from "@/lib/voice/audio";
import { peekVoice, prepareVoice } from "@/lib/voice/free-voice";
import { plainText, useLettersOf } from "./CardText";
import { ListenPlayer, type QueueItem } from "./ListenPlayer";
import { ShadowPicker, type SubjectGroup } from "./ShadowPicker";
import { KeptSets, sessionsCount, SetBoard } from "./ShadowSets";
import { clock, ShadowSession, type ShadowResult } from "./ShadowSession";
import "./shadowing.css";

type Lang = "en" | "ar";
/** `part`: which session of which set it is, so that finishing it is written down there. */
type Part = { set: string; n: number };
type Open =
  | { way: "speak"; id: number; scope: string; items: ShadowItem[]; part?: Part }
  | { way: "listen"; id: number; scope: string; items: QueueItem[]; part?: Part };

const KINDS: Kind[] = ["mix", "hard", "due", "new"];
/** A ring of the field opens out this often, in seconds (the library's pace). */
const RING_EVERY_S = 2.6;

const idOf = (subject: string, sub: string) => `${subject}\n${sub}`;
/** What a set was made from, on today's board: whole subjects and single sub-subjects; empty is all. */
const subsFrom = (from: string[], subjects: SubjectGroup[]) =>
  subjects
    .map((group) => ({
      ...group,
      subs:
        !from.length || from.includes(group.name)
          ? group.subs
          : group.subs.filter((one) => from.includes(one.id)),
    }))
    .filter((group) => group.subs.length);
const cardsFrom = (groups: SubjectGroup[]): QueueItem[] =>
  once(
    groups.flatMap((group) =>
      group.subs.flatMap((one) =>
        one.items.map((item) => ({ ...item, from: `${group.name} · ${one.name}` })),
      ),
    ),
  );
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
 * Shadowing: the cards of the flashcards page out loud. The learner ticks what they want from their
 * board (all of it when nothing is ticked), then listens to it all hands free, says it back card by
 * card, or goes through it in kept sessions of up to 30 cards (`set` in the address is the open one).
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
  const navigate = useNavigate();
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
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<Kind>("mix");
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
    setTicked(readPick(deck ?? ""));
    setOpen(null);
    setEnded(null);
    setReady(true);
    window.addEventListener("rita-cloud-sync", read);
    return () => window.removeEventListener("rita-cloud-sync", read);
  }, [resolved, deck]);
  /** The session of the open set that was started last. */
  const last = useRef<number | null>(null);
  // Another address (the browser's own Back, too) closes what was playing.
  useEffect(() => {
    setOpen(null);
    setEnded(null);
    setProblem(null);
    last.current = null;
    if (!setId) window.scrollTo({ top: 0 });
  }, [setId]);
  // Coming from a subject or a sub-subject of the flashcards page: that is what is ticked.
  const [came, setCame] = useState(false);
  useEffect(() => {
    if (!ready || came || !subject) return;
    const group = subjects.find((one) => one.name === subject);
    if (!group) return;
    setCame(true);
    const one = group.subs.find((inside) => inside.name === sub);
    setTicked(new Set((one ? [one] : group.subs).map((inside) => inside.id)));
  }, [came, ready, subject, sub, subjects]);

  const pick = (next: Set<string>) => {
    setTicked(next);
    try {
      localStorage.setItem(pickKey(deck ?? ""), JSON.stringify([...next]));
    } catch {
      /* full or blocked: it is only a convenience */
    }
  };

  /** What is ticked and still on the board: whole subjects by name, the rest by sub-subject. */
  const from = useMemo(() => {
    const some = subjects.some((group) => group.subs.some((one) => ticked.has(one.id)));
    if (!some) return [];
    return subjects.flatMap((group) => {
      const on = group.subs.filter((one) => ticked.has(one.id)).map((one) => one.id);
      return on.length === group.subs.length ? [group.name] : on;
    });
  }, [subjects, ticked]);
  const chosen = useMemo(() => cardsFrom(subsFrom(from, subjects)), [from, subjects]);
  const board = useMemo(
    () => new Map(cardsFrom(subjects).map((item) => [shortKey(item.key), item])),
    [subjects],
  );
  const have = useMemo(() => tally(chosen, marks, today), [chosen, marks, today]);
  const amount = kind === "mix" ? have.total : have[kind];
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
  const scope = nameOf(from, "mix");
  const ofKind = (items: QueueItem[], of: Kind) =>
    of === "mix" ? items : items.filter((item) => standing(marks[item.key], today) === of);

  /** Writes down when a session was started. */
  const startPart = (part?: Part) => {
    const kept = part && readSets().find((one) => one.id === part.set);
    if (kept) setSets(saveSet(started(kept, part.n, Date.now())));
  };
  const listen = (items: QueueItem[], name: string, part?: Part) => {
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    void prepareVoice(items[0].text, items[0].lang);
    setProblem(null);
    setEnded(null);
    startPart(part);
    setOpen({ way: "listen", id: Date.now(), scope: name, items, part });
  };
  const speak = async (items: ShadowItem[], name: string, part?: Part) => {
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    if (!canHear(items[0].lang)) {
      setProblem("deaf");
      return;
    }
    setStarting(true);
    items.slice(0, 2).forEach((item) => void prepareVoice(item.text, item.lang));
    const allowed = await askForMicrophone();
    setStarting(false);
    if (!allowed) {
      setProblem("blocked");
      return;
    }
    setProblem(null);
    setEnded(null);
    startPart(part);
    setOpen({ way: "speak", id: Date.now(), scope: name, items, part });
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

  /** Opens the set of what is picked: the kept one if there is one, with the cards added since. */
  const openSet = (id?: string) => {
    const kept = id
      ? sets.find((one) => one.id === id)
      : sets.find((one) => one.kind === kind && one.from.join("\t") === from.join("\t"));
    const now = Date.now();
    const ends = kept && !nextOf(sessionsOf(kept, board), marks);
    // "Hard" and the like are other cards every time, so a finished one starts anew.
    const fresh = !kept || (!id && ends && kept.kind !== "mix");
    const items = kept
      ? ofKind(cardsFrom(subsFrom(kept.from, subjects)), kept.kind)
      : ofKind(chosen, kind);
    const set = fresh
      ? newSet(setName(now), kind, from, items, now)
      : { ...(id && kept.kind !== "mix" ? kept : withNew(kept, items)), used: now };
    // One that starts anew takes the place of the finished one.
    setSets(saveSet(set, fresh ? kept?.id : undefined));
    void navigate({ to: "/shadowing", search: { set: set.id } });
  };
  const finishPart = ({ set, n }: Part, how: number, on = true) => {
    const kept = readSets().find((one) => one.id === set);
    if (kept) setSets(saveSet(finish(kept, n, how, on)));
  };
  const set = sets.find((one) => one.id === setId);
  const sessions = useMemo(() => (set ? sessionsOf(set, board) : []), [set, board]);
  // The first card is here before "Listen" is tapped, so it sounds at once.
  const first = set ? nextOf(sessions, marks)?.items[0] : chosen[0];
  useEffect(() => {
    if (!first) return;
    const id = window.setTimeout(() => void peekVoice(first.text, first.lang), 400);
    return () => window.clearTimeout(id);
  }, [first]);

  const title = set ? nameOf(set.from, set.kind) : "";
  const nameOfSession = (n: number) => t(`Session ${n + 1}`, `الجلسة ${n + 1}`) + ` · ${title}`;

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
          if (!more) setOpen(null); // back to the sessions, with the next one open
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
          if (open.part && results.some((one) => one.outcome !== "unheard"))
            finishPart(open.part, SAID);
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
              set && after
                ? {
                    name: t(`On to session ${after.n + 1}`, `كمّل على الجلسة ${after.n + 1}`),
                    go: () => {
                      last.current = after.n;
                      const left = after.items.filter((item) => !isTicked(marks[item.key]));
                      void speak(left, nameOfSession(after.n), { set: set.id, n: after.n });
                    },
                  }
                : null
            }
            home={set ? t("Back to the sessions", "رجوع للجلسات") : undefined}
            onHome={() => {
              setOpen(null);
              setEnded(null);
            }}
          />
        </main>
      </div>
    );
  }

  const cards = (n: number) => t(`${n} ${n === 1 ? "card" : "cards"}`, `${n} كرت`);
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

  if (ready && set && sessions.length) {
    const review = () => {
      const all = sessions.flatMap((one) => one.items);
      const wanted = all.filter((item) =>
        ["hard", "due"].includes(standing(marks[item.key], today)),
      );
      return pickSession(wanted, marks, "mix", EACH, today) as QueueItem[];
    };
    const reviewName = `${t("Review", "مراجعة")} · ${title}`;
    return (
      <div className="sh min-h-screen">
        <SiteHeader />
        <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          <SetBoard
            key={set.id}
            lang={lang}
            speaks={hears}
            name={title}
            made={madeAt(set)}
            sessions={sessions}
            marks={marks}
            today={today}
            starting={starting}
            problem={trouble}
            last={last.current}
            onStart={(way, session, items) => {
              const part = { set: set.id, n: session.n };
              last.current = session.n;
              if (way === "listen") listen(items as QueueItem[], nameOfSession(session.n), part);
              else void speak(items, nameOfSession(session.n), part);
            }}
            onReview={(way) =>
              way === "listen" ? listen(review(), reviewName) : void speak(review(), reviewName)
            }
            onTick={onTick}
            onFinish={(session, on) =>
              finishPart({ set: set.id, n: session.n }, on ? BY_HAND : HEARD | SAID | BY_HAND, on)
            }
            onBack={() => void navigate({ to: "/shadowing", search: {} })}
          />
        </main>
      </div>
    );
  }

  const kept = sets
    .map((one) => {
      const parts = sessionsOf(one, board);
      return {
        id: one.id,
        name: nameOf(one.from, one.kind),
        made: madeAt(one),
        used: one.used,
        of: parts.length,
        finished: parts.filter((part) => isFinished(part, marks)).length,
      };
    })
    .filter((one) => one.of);
  const many = Math.ceil(amount / EACH);

  return (
    <div className="sh min-h-screen">
      <SiteHeader />
      <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <Hero lang={lang} speaks={hears} />
        <section className="sh-wrap">
          {!ready ? (
            <div className="sh-wait" role="status" aria-label={t("Loading", "عم نحمّل")} />
          ) : !deck ? (
            <div className="sh-empty">
              <h2>{t("Not in this language yet", "لسا مش موجودة بهاللغة")}</h2>
              <p>
                {t(
                  "Shadowing doesn't have a voice for this language yet. Switch your learning language from the menu to practise.",
                  "الشادوينق لسا ما إله صوت لهاللغة. بدّل لغة التعلّم من القائمة عشان تتدرّب.",
                )}
              </p>
            </div>
          ) : !subjects.length ? (
            <div className="sh-empty">
              <AudioLines size={34} aria-hidden="true" />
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
          ) : (
            <>
              {kept.length > 0 && <KeptSets lang={lang} sets={kept} onOpen={openSet} />}
              <div className="sh-desk">
                <ShadowPicker
                  key={String(came)} // opens on what was sent
                  lang={lang}
                  subjects={subjects}
                  picked={ticked}
                  marks={marks}
                  today={today}
                  onPick={pick}
                />
                <aside className="sh-panel">
                  <div className="sh-ready">
                    <h2>
                      {amount ? cards(amount) : t("Nothing here right now", "ما في إشي هون هلأ")}
                    </h2>
                    <p>
                      <bdi>{scope}</bdi>
                    </p>
                  </div>
                  <div className="sh-row" role="group" aria-label={t("Which cards", "أي كروت")}>
                    {KINDS.filter((k) => k === "mix" || k === kind || have[k]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        className="sh-pill"
                        aria-pressed={k === kind}
                        onClick={() => setKind(k)}
                      >
                        {kinds[k]}
                        {k !== "mix" && <small>{have[k]}</small>}
                      </button>
                    ))}
                  </div>
                  <div className="sh-act" data-three={(many <= 1 && hears) || undefined}>
                    <button
                      type="button"
                      className="sh-go is-sets"
                      disabled={!amount}
                      onClick={() => openSet()}
                    >
                      <Layers aria-hidden="true" />
                      <span>
                        {t("Sessions", "الجلسات")}
                        <small>
                          {amount
                            ? t(
                                `${sessionsCount("en", many)} of ${Math.min(EACH, amount)}`,
                                `${sessionsCount("ar", many)} من ${Math.min(EACH, amount)}`,
                              )
                            : cards(0)}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="sh-go is-second is-listen"
                      disabled={!amount}
                      onClick={() => listen(ofKind(chosen, kind), scope)}
                    >
                      <Headphones aria-hidden="true" />
                      <span>
                        {many > 1 ? t("Listen to all", "اسمع الكل") : t("Listen", "اسمع")}
                        <small>
                          {t(`${cards(amount)}, one after the other`, `${cards(amount)} ورا بعض`)}
                        </small>
                      </span>
                    </button>
                    {many <= 1 && hears && (
                      <button
                        type="button"
                        className="sh-go is-second is-speak"
                        disabled={!amount || starting}
                        onClick={() =>
                          void speak(pickSession(chosen, marks, kind, EACH, today), scope)
                        }
                      >
                        <Mic aria-hidden="true" />
                        <span>
                          {t("Speak", "احكي")}
                          <small>
                            {starting
                              ? t("Opening the microphone…", "عم نفتح المايك…")
                              : t(`${cards(amount)}, say them back`, `${cards(amount)} قولها وراه`)}
                          </small>
                        </span>
                      </button>
                    )}
                  </div>
                  <p className="sh-mix">
                    {many > 1
                      ? !hears
                        ? t(
                            "Listen thirty at a time. Your sessions are kept, so you carry on where you stopped.",
                            "اسمع ثلاثين ثلاثين. جلساتك بتضل محفوظة، وبتكمّل من وين وقفت.",
                          )
                        : t(
                            "Listen or speak thirty at a time. Your sessions are kept, so you carry on where you stopped.",
                            "اسمع أو احكي ثلاثين ثلاثين. جلساتك بتضل محفوظة، وبتكمّل من وين وقفت.",
                          )
                      : t(
                          `A session is kept with its ticks, so you can come back to it. With more than ${EACH} cards you get more sessions.`,
                          `الجلسة بتضل محفوظة مع الصح اللي فيها، وبترجعلها أي وقت. وإذا زادوا عن ${EACH} كرت بيصير عندك أكثر من جلسة.`,
                        )}
                  </p>
                  {!hears && (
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
                  )}
                  {trouble && (
                    <p className="sh-note" role="alert">
                      {trouble}
                    </p>
                  )}
                </aside>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

function Hero({ lang, speaks }: { lang: Lang; speaks: boolean }) {
  const title = useRef<HTMLHeadingElement>(null);
  const words = useRef<HTMLDivElement>(null);
  return (
    <section className="sh-hero">
      <SplashField origin={title} quiet={words} tone="white" ringEvery={RING_EVERY_S} />
      <div className="sh-hero-in" ref={words}>
        <h1 ref={title} dir="ltr">
          Shadowing
        </h1>
        <p>
          {speaks
            ? lang === "ar"
              ? "اسمع كروتك كلها، أو قولها ورا الصوت واعرف أي صوت بدك تصلّح."
              : "Listen to all your cards, or say them back and find out which sound to fix."
            : lang === "ar"
              ? "اسمع كروتك كلها، وقول كل كرت ورا الصوت."
              : "Listen to all your cards, and say each one after the voice."}
        </p>
      </div>
    </section>
  );
}

function End({
  lang,
  results,
  seconds,
  onAgain,
  next,
  home,
  onHome,
}: {
  lang: Lang;
  results: ShadowResult[];
  seconds: number;
  onAgain: (items: ShadowItem[]) => void;
  /** The set's next session, when this was one of a set. */
  next: { name: string; go: () => void } | null;
  home?: string;
  onHome: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  const right = results.filter((r) => r.outcome === "right").length;
  const back = results.filter((r) => r.outcome !== "right");
  const hard = back.filter((r) => r.outcome !== "mine");
  const sounds = new Map<string, number>();
  for (const { sound } of results) if (sound) sounds.set(sound, (sounds.get(sound) ?? 0) + 1);
  const top = [...sounds.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const said = results.find((r) => r.sound === top)?.item.lang;
  const tip = top && said ? soundTip(top, said) : null;
  const when: Record<Outcome, string> = {
    right: "",
    later: t("Comes back tomorrow", "بترجع بكرا"),
    mine: t("You said it was right: we check tomorrow", "قلت إنها صح، بنتأكد بكرا"),
    wrong: t("Comes back next session", "بترجع الجلسة الجاي"),
    unheard: t("Not heard, so it doesn't count", "ما انسمعت، فما انحسبت"),
  };
  return (
    <section className="sh-end">
      <h1>
        {t(`${right} of ${results.length} first time`, `${right} من ${results.length} من أول مرة`)}
      </h1>
      <p>
        {back.length
          ? t(
              `${back.length} will come back to you.`,
              back.length === 1 ? "كرت واحد بيرجعلك." : `${back.length} بيرجعولك.`,
            )
          : t("Nothing comes back before tomorrow.", "ولا كرت بيرجع قبل بكرا.")}{" "}
        <bdi dir="ltr">{clock(seconds)}</bdi>
      </p>
      {top && tip && (
        <div className="sh-sound">
          <strong dir="ltr" data-long={hasName(top) || undefined}>
            {t(soundName(top).en, soundName(top).ar)}
          </strong>
          <div>
            <b>{t("The sound to work on most", "أكثر صوت بدك تشتغل عليه")}</b>
            <p>{t(tip.en, tip.ar)}</p>
          </div>
        </div>
      )}
      {back.length > 0 && (
        <ul className="sh-list">
          {back.map((r) => (
            <li key={r.item.key}>
              <bdi dir="ltr" lang={r.item.lang}>
                {plainText(r.item.text)}
              </bdi>
              <span>{when[r.outcome]}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="sh-row">
        {next && (
          <button type="button" className="sh-go" onClick={next.go}>
            {next.name}
          </button>
        )}
        {hard.length > 0 && (
          <button
            type="button"
            className={next ? "sh-pill" : "sh-go"}
            onClick={() => onAgain(hard.map((r) => r.item))}
          >
            {t("Do the hard ones again", "عيد الصعبة هلأ")}
          </button>
        )}
        <button
          type="button"
          className={next || hard.length ? "sh-pill" : "sh-go"}
          onClick={onHome}
        >
          {home ?? t("Back to my subjects", "رجوع للمواد")}
        </button>
      </div>
    </section>
  );
}
