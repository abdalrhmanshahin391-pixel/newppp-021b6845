import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AudioLines, Headphones, Mic } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { SplashField } from "@/components/language/SplashField";
import { askForMicrophone, hearingMode } from "@/components/repeat/repeat-voice";
import { useActiveLanguage, useLanguageResolved } from "@/lib/language-scope";
import { shadowItems, unsaid, type ShadowItem, type ShadowLang } from "@/lib/shadowing/cards";
import {
  dayOf,
  markAfter,
  mixCounts,
  pickSession,
  SIZES,
  standing,
  tally,
  type Kind,
  type Marks,
  type Outcome,
} from "@/lib/shadowing/progress";
import { readMarks, saveMark } from "@/lib/shadowing/progress-store";
import { soundName, soundTip } from "@/lib/shadowing/tips";
import { readCards, useCardsVersion } from "@/lib/use-flashcards";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { wakeAudio } from "@/lib/voice/audio";
import { peekVoice, prepareVoice } from "@/lib/voice/free-voice";
import { ListenPlayer, type QueueItem } from "./ListenPlayer";
import { ShadowPicker, type SubjectGroup } from "./ShadowPicker";
import { clock, ShadowSession, type ShadowResult } from "./ShadowSession";
import "./shadowing.css";

type Lang = "en" | "ar";
type Open =
  | { way: "speak"; id: number; scope: string; items: ShadowItem[] }
  | { way: "listen"; id: number; scope: string; items: QueueItem[] };

const KINDS: Kind[] = ["mix", "hard", "due", "new"];
/** A ring of the field opens out this often, in seconds (the library's pace). */
const RING_EVERY_S = 2.6;

/** The same text saved in two sub-subjects is practised once. */
function once<T extends ShadowItem>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.key) && seen.add(item.key));
}

const idOf = (subject: string, sub: string) => `${subject}\n${sub}`;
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
 * Shadowing: the learner's own flashcards out loud. They tick what they want from their board (all
 * of it when nothing is ticked), then listen to it all hands free, or say it back card by card.
 */
export function ShadowingPage({ subject, sub }: { subject?: string; sub?: string }) {
  const lang = useUiLanguage();
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const active = useActiveLanguage();
  const resolved = useLanguageResolved();
  const deck: ShadowLang | null = active === "de" ? "de" : !active || active === "en" ? "en" : null;
  const board = useStudySubjects();
  const version = useCardsVersion();
  const [ready, setReady] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [kind, setKind] = useState<Kind>("mix");
  const [size, setSize] = useState<number>(20);
  const [open, setOpen] = useState<Open | null>(null);
  const [ended, setEnded] = useState<{ results: ShadowResult[]; seconds: number } | null>(null);
  const [problem, setProblem] = useState<null | "blocked" | "deaf">(null);
  const [starting, setStarting] = useState(false);
  const today = dayOf(new Date());

  const subjects: SubjectGroup[] = useMemo(() => {
    void version;
    if (!deck) return [];
    return board.subjects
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
          unsaid: cards.reduce((n, list) => n + unsaid(list), 0),
        };
      })
      .filter((group) => group.items.length);
  }, [board.subjects, deck, version]);

  // The board and the marks live on the device: read once it is known whose language is on, and
  // again when the account's copy arrives.
  useEffect(() => {
    if (!resolved) return;
    const read = () => setMarks(readMarks());
    read();
    setTicked(readPick(deck ?? ""));
    setOpen(null);
    setEnded(null);
    setReady(true);
    window.addEventListener("rita-cloud-sync", read);
    return () => window.removeEventListener("rita-cloud-sync", read);
  }, [resolved, deck]);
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

  /** What is ticked and still on the board, and the cards in it. */
  const chosen = useMemo(() => {
    const groups = subjects
      .map((group) => ({ ...group, subs: group.subs.filter((one) => ticked.has(one.id)) }))
      .filter((group) => group.subs.length);
    const from = groups.length ? groups : subjects;
    const names = !groups.length
      ? []
      : groups.flatMap((group) => {
          const whole = subjects.find((one) => one.name === group.name);
          return group.subs.length === whole?.subs.length
            ? [group.name]
            : group.subs.map((one) => `${group.name} · ${one.name}`);
        });
    const items: QueueItem[] = once(
      from.flatMap((group) =>
        group.subs.flatMap((one) =>
          one.items.map((item) => ({ ...item, from: `${group.name} · ${one.name}` })),
        ),
      ),
    );
    return { names, items };
  }, [subjects, ticked]);
  const have = useMemo(() => tally(chosen.items, marks, today), [chosen.items, marks, today]);
  const amount = kind === "mix" ? have.total : have[kind];
  const scope =
    chosen.names.length === 0
      ? t("All subjects", "كل المواد")
      : chosen.names.length === 1
        ? chosen.names[0]
        : t(`${chosen.names.length} picked`, `${chosen.names.length} مختارة`);

  // The first card is here before "Listen" is tapped, so it sounds at once.
  const first = chosen.items[0];
  useEffect(() => {
    if (!first) return;
    const id = window.setTimeout(() => void peekVoice(first.text, first.lang), 400);
    return () => window.clearTimeout(id);
  }, [first]);

  const listen = () => {
    const items =
      kind === "mix"
        ? chosen.items
        : chosen.items.filter((item) => standing(marks[item.key], today) === kind);
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    void prepareVoice(items[0].text, items[0].lang);
    setOpen({ way: "listen", id: Date.now(), scope, items });
  };
  const speak = async (items: ShadowItem[], from: string) => {
    if (!items.length) return;
    wakeAudio(); // inside the tap, before anything waits
    if (hearingMode() === "none") {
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
    setOpen({ way: "speak", id: Date.now(), scope: from, items });
  };

  const onOutcome = useCallback((item: ShadowItem, outcome: Outcome) => {
    const mark = markAfter(readMarks()[item.key], outcome, dayOf(new Date()));
    if (mark) setMarks(saveMark(item.key, mark));
  }, []);

  if (open?.way === "listen") {
    return (
      <ListenPlayer
        key={open.id}
        lang={lang}
        scope={open.scope}
        items={open.items}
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
        onFinished={(results, seconds) => setEnded({ results, seconds })}
        onQuit={() => setOpen(null)}
      />
    );
  }
  if (open && ended) {
    return (
      <div className="sh min-h-screen">
        <SiteHeader />
        <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          <End
            lang={lang}
            results={ended.results}
            seconds={ended.seconds}
            onAgain={(items) => void speak(items, open.scope)}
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
  const kinds: Record<Kind, string> = {
    mix: t("All", "الكل"),
    hard: t("Hard", "الصعبة"),
    due: t("To review", "للمراجعة"),
    new: t("New", "جديدة"),
  };
  const mix = mixCounts(have, size);
  const round = Math.min(size, amount);
  const inside = [
    mix.hard && t(`${mix.hard} hard`, `${mix.hard} صعبة`),
    mix.due && t(`${mix.due} to review`, `${mix.due} للمراجعة`),
    mix.new && t(`${mix.new} new`, `${mix.new} جديدة`),
    mix.resting && t(`${mix.resting} ahead of time`, `${mix.resting} قبل وقتها`),
  ].filter(Boolean);

  return (
    <div className="sh min-h-screen">
      <SiteHeader />
      <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <Hero lang={lang} />
        <section className="sh-wrap">
          {!ready ? (
            <div className="sh-wait" role="status" aria-label={t("Loading", "عم نحمّل")} />
          ) : !deck ? (
            <div className="sh-empty">
              <h2>{t("German and English for now", "للألماني والإنجليزي حاليًا")}</h2>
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
                    <bdi>{chosen.names.length > 1 ? chosen.names.join(t(", ", "، ")) : scope}</bdi>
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
                <div className="sh-act">
                  <button type="button" className="sh-go" disabled={!amount} onClick={listen}>
                    <Headphones aria-hidden="true" />
                    <span>
                      {t("Listen", "اسمع")}
                      <small>
                        {t(`${cards(amount)}, one after the other`, `${cards(amount)} ورا بعض`)}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="sh-go is-second"
                    disabled={!amount || starting}
                    onClick={() =>
                      void speak(pickSession(chosen.items, marks, kind, size, today), scope)
                    }
                  >
                    <Mic aria-hidden="true" />
                    <span>
                      {t("Speak", "احكي")}
                      <small>
                        {starting
                          ? t("Opening the microphone…", "عم نفتح المايك…")
                          : t(`${cards(round)}, say them back`, `${cards(round)} قولها وراه`)}
                      </small>
                    </span>
                  </button>
                </div>
                <div
                  className="sh-size"
                  role="group"
                  aria-label={t("Cards each time you speak", "كم كرت كل مرة بتحكي")}
                >
                  <span>{t("Speak", "احكي")}</span>
                  {SIZES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="sh-pill"
                      aria-pressed={n === size}
                      onClick={() => setSize(n)}
                    >
                      {n}
                    </button>
                  ))}
                  <span>{t("at a time", "كل مرة")}</span>
                </div>
                {kind === "mix" && inside.length > 0 && (
                  <p className="sh-mix">
                    {t(`Picked for you: ${inside.join(", ")}.`, `بنختارلك: ${inside.join("، ")}.`)}
                  </p>
                )}
                {problem && (
                  <p className="sh-note" role="alert">
                    {problem === "blocked"
                      ? t(
                          "Uzywa needs your microphone to hear you. Allow it for this site in the browser settings, then try again.",
                          "Uzywa بدها المايك عشان تسمعك. اسمح للموقع يستخدم المايك من إعدادات المتصفح، وجرّب كمان مرة.",
                        )
                      : t(
                          "This browser can't hear the microphone. Open Uzywa in Safari or Chrome.",
                          "هاد المتصفح ما بيقدر يسمع المايك. افتح Uzywa على سفاري أو كروم.",
                        )}
                  </p>
                )}
              </aside>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function Hero({ lang }: { lang: Lang }) {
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
          {lang === "ar"
            ? "اسمع كروتك كلها، أو قولها ورا الصوت واعرف أي صوت بدك تصلّح."
            : "Listen to all your cards, or say them back and find out which sound to fix."}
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
  onHome,
}: {
  lang: Lang;
  results: ShadowResult[];
  seconds: number;
  onAgain: (items: ShadowItem[]) => void;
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
          ? t(`${back.length} will come back to you.`, `${back.length} بيرجعولك.`)
          : t("Nothing comes back before tomorrow.", "ولا كرت بيرجع قبل بكرا.")}{" "}
        <bdi dir="ltr">{clock(seconds)}</bdi>
      </p>
      {top && tip && (
        <div className="sh-sound">
          <strong dir="ltr" data-long={top === "length" || top === "article" || undefined}>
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
                {r.item.text}
              </bdi>
              <span>{when[r.outcome]}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="sh-row">
        {hard.length > 0 && (
          <button type="button" className="sh-go" onClick={() => onAgain(hard.map((r) => r.item))}>
            {t("Do the hard ones again", "عيد الصعبة هلأ")}
          </button>
        )}
        <button type="button" className={hard.length ? "sh-pill" : "sh-go"} onClick={onHome}>
          {t("Back to my subjects", "رجوع للمواد")}
        </button>
      </div>
    </section>
  );
}
