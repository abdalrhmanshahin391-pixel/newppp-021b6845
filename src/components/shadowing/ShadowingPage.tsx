import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AudioLines } from "lucide-react";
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
  squares,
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
import { prepareVoice } from "@/lib/voice/free-voice";
import { clock, ShadowSession, type ShadowResult } from "./ShadowSession";
import "./shadowing.css";

type Lang = "en" | "ar";
type SubGroup = { name: string; items: ShadowItem[] };
type SubjectGroup = { name: string; subs: SubGroup[]; items: ShadowItem[]; unsaid: number };
type Session = { id: number; scope: string; items: ShadowItem[] };

const KINDS: Kind[] = ["mix", "hard", "due", "new"];
/** A ring of the field opens out this often, in seconds (the library's pace). */
const RING_EVERY_S = 2.6;

/** The same text saved in two sub-subjects is practised once. */
function once(items: ShadowItem[]): ShadowItem[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.key) && seen.add(item.key));
}

/**
 * Shadowing: the learner's own flashcards said out loud. They pick a subject, or one sub-subject,
 * and how many cards; the page picks which ones (hard, due, new), so a subject of 500 cards is
 * worked through 15 to 30 at a time.
 */
export function ShadowingPage({ subject, sub }: { subject?: string; sub?: string }) {
  const lang = useUiLanguage();
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const active = useActiveLanguage();
  const resolved = useLanguageResolved();
  const speech: ShadowLang | null =
    active === "de" ? "de" : !active || active === "en" ? "en" : null;
  const board = useStudySubjects();
  const version = useCardsVersion();
  const [ready, setReady] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const [chosen, setChosen] = useState<string | null>(subject ?? null);
  const [kind, setKind] = useState<Kind>("mix");
  const [size, setSize] = useState<number>(20);
  const [session, setSession] = useState<Session | null>(null);
  const [ended, setEnded] = useState<{ results: ShadowResult[]; seconds: number } | null>(null);
  const [problem, setProblem] = useState<null | "blocked" | "deaf">(null);
  const [starting, setStarting] = useState(false);
  const today = dayOf(new Date());

  // The board and the marks live on the device: read once it is known whose language is on, and
  // again when the account's copy arrives.
  useEffect(() => {
    if (!resolved) return;
    const read = () => setMarks(readMarks());
    read();
    setReady(true);
    window.addEventListener("rita-cloud-sync", read);
    return () => window.removeEventListener("rita-cloud-sync", read);
  }, [resolved, active]);
  useEffect(() => {
    setSession(null);
    setEnded(null);
  }, [active]);

  const subjects: SubjectGroup[] = useMemo(() => {
    void version;
    return board.subjects
      .map((group) => {
        const cards = group.subs.map((one) => readCards(group.name, one.name));
        const subs = group.subs
          .map((one, i) => ({ name: one.name, items: shadowItems(cards[i]) }))
          .filter((one) => one.items.length);
        const left = cards.reduce((n, list) => n + unsaid(list), 0);
        return {
          name: group.name,
          subs,
          items: once(subs.flatMap((one) => one.items)),
          unsaid: left,
        };
      })
      .filter((group) => group.items.length);
  }, [board.subjects, version]);

  const current = subjects.find((group) => group.name === chosen) ?? subjects[0] ?? null;

  const start = useCallback(
    async (scope: string, items: ShadowItem[]) => {
      if (!items.length || !speech) return;
      wakeAudio(); // inside the tap, before anything waits
      if (hearingMode() === "none") {
        setProblem("deaf");
        return;
      }
      setStarting(true);
      void prepareVoice(items[0].text, speech);
      const allowed = await askForMicrophone();
      setStarting(false);
      if (!allowed) {
        setProblem("blocked");
        return;
      }
      setProblem(null);
      setEnded(null);
      setSession({ id: Date.now(), scope, items });
    },
    [speech],
  );

  const onOutcome = useCallback((item: ShadowItem, outcome: Outcome) => {
    const mark = markAfter(readMarks()[item.key], outcome, dayOf(new Date()));
    if (mark) setMarks(saveMark(item.key, mark));
  }, []);

  if (session && !ended && speech) {
    return (
      <ShadowSession
        key={session.id}
        lang={lang}
        speech={speech}
        scope={session.scope}
        items={session.items}
        onOutcome={onOutcome}
        onFinished={(results, seconds) => setEnded({ results, seconds })}
        onQuit={() => setSession(null)}
      />
    );
  }

  return (
    <div className="sh min-h-screen">
      <SiteHeader />
      <main dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        {session && ended && speech ? (
          <End
            lang={lang}
            speech={speech}
            results={ended.results}
            seconds={ended.seconds}
            onAgain={(items) => void start(session.scope, items)}
            onHome={() => {
              setSession(null);
              setEnded(null);
            }}
          />
        ) : (
          <Home
            lang={lang}
            speech={speech}
            ready={ready}
            subjects={subjects}
            current={current}
            wantedSub={sub}
            marks={marks}
            today={today}
            kind={kind}
            size={size}
            starting={starting}
            onSubject={setChosen}
            onKind={setKind}
            onSize={setSize}
            onStart={(scope, items) =>
              void start(scope, pickSession(items, marks, kind, size, today))
            }
            note={
              problem === "blocked"
                ? t(
                    "Uzywa needs your microphone to hear you. Allow it for this site in the browser settings, then start again.",
                    "Uzywa بدها المايك عشان تسمعك. اسمح للموقع يستخدم المايك من إعدادات المتصفح، وبعدين ابدأ كمان مرة.",
                  )
                : problem === "deaf"
                  ? t(
                      "This browser can't hear the microphone. Open Uzywa in Safari or Chrome.",
                      "هاد المتصفح ما بيقدر يسمع المايك. افتح Uzywa على سفاري أو كروم.",
                    )
                  : null
            }
          />
        )}
      </main>
    </div>
  );
}

function Home({
  lang,
  speech,
  ready,
  subjects,
  current,
  wantedSub,
  marks,
  today,
  kind,
  size,
  starting,
  note,
  onSubject,
  onKind,
  onSize,
  onStart,
}: {
  lang: Lang;
  speech: ShadowLang | null;
  ready: boolean;
  subjects: SubjectGroup[];
  current: SubjectGroup | null;
  wantedSub?: string;
  marks: Marks;
  today: number;
  kind: Kind;
  size: number;
  starting: boolean;
  note: string | null;
  onSubject: (name: string) => void;
  onKind: (kind: Kind) => void;
  onSize: (size: number) => void;
  onStart: (scope: string, items: ShadowItem[]) => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const title = useRef<HTMLHeadingElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const wanted = useRef<HTMLElement | null>(null);
  const have = useMemo(
    () => (current ? tally(current.items, marks, today) : null),
    [current, marks, today],
  );

  // Coming from a sub-subject of the flashcards page: it is brought into view.
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !wantedSub || !wanted.current) return;
    jumped.current = true;
    wanted.current.scrollIntoView({ block: "center" });
  }, [wantedSub, current]);

  const names: Record<Kind, string> = {
    mix: t("Smart mix", "خليط ذكي"),
    hard: t("Hard", "الصعبة"),
    due: t("To review", "للمراجعة"),
    new: t("New", "جديدة"),
  };
  const amount = (k: Kind) => (!have || k === "mix" ? (have?.total ?? 0) : have[k]);
  const count = Math.min(size, amount(kind));
  const mix = have ? mixCounts(have, size) : null;
  const line =
    kind === "mix" && mix
      ? `${[
          mix.hard && t(`${mix.hard} hard`, `${mix.hard} صعبة`),
          mix.due && t(`${mix.due} to review`, `${mix.due} للمراجعة`),
          mix.new && t(`${mix.new} new`, `${mix.new} جديدة`),
          mix.resting && t(`${mix.resting} ahead of time`, `${mix.resting} قبل وقتها`),
        ]
          .filter(Boolean)
          .join(t(", ", "، "))}. ${t("The page picks them for you.", "الصفحة بتختارهم لحالها.")}`
      : kind === "hard"
        ? t("The ones that gave you trouble last time.", "الكروت اللي تعبتك آخر مرة.")
        : kind === "due"
          ? t("Said right before, and time to check again.", "لفظتها صح قبل، وصار وقت تتأكد منها.")
          : t(
              "Not practised yet, in the order of your cards.",
              "لسا ما تدرّبت عليها، بترتيب كروتك.",
            );
  const cards = (n: number) => t(`${n} ${n === 1 ? "card" : "cards"}`, `${n} كرت`);

  return (
    <>
      <section className="sh-hero">
        <SplashField origin={title} quiet={words} tone="white" ringEvery={RING_EVERY_S} />
        <div className="sh-hero-in" ref={words}>
          <h1 ref={title} dir="ltr">
            Shadowing
          </h1>
          <p>
            {t(
              "Hear your own cards, say them back, and find out which sound to fix.",
              "اسمع كروتك، قلّدها، واعرف أي صوت بدك تصلّح.",
            )}
          </p>
          {current && have && speech && (
            <div className="sh-box">
              <div
                className="sh-row"
                role="group"
                aria-label={t("What to practise", "شو بدك تتدرّب عليه")}
              >
                {KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="sh-pill"
                    aria-pressed={k === kind}
                    disabled={k !== "mix" && !amount(k)}
                    onClick={() => onKind(k)}
                  >
                    {names[k]}
                    {k !== "mix" && <small>{amount(k)}</small>}
                  </button>
                ))}
              </div>
              <div
                className="sh-size"
                role="group"
                aria-label={t("Cards in a session", "كم كرت بالجلسة")}
              >
                <span>{t("How many cards?", "كم كرت؟")}</span>
                {SIZES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="sh-pill"
                    aria-pressed={n === size}
                    onClick={() => onSize(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="sh-go"
                disabled={!count || starting}
                onClick={() => onStart(current.name, current.items)}
              >
                {starting
                  ? t("Opening the microphone…", "عم نفتح المايك…")
                  : count
                    ? t(
                        `Start ${cards(count)} from ${current.name}`,
                        `ابدأ ${cards(count)} من ${current.name}`,
                      )
                    : t("Nothing here right now", "ما في إشي هون هلأ")}
              </button>
              <p className="sh-mix">{line}</p>
            </div>
          )}
          {note && (
            <p className="sh-note" role="alert">
              {note}
            </p>
          )}
        </div>
      </section>

      <section className="sh-wrap">
        {!ready ? (
          <div className="sh-wait" role="status" aria-label={t("Loading", "عم نحمّل")} />
        ) : !speech ? (
          <div className="sh-empty">
            <h2>{t("German and English for now", "للألماني والإنجليزي حاليًا")}</h2>
            <p>
              {t(
                "Shadowing doesn't have a voice for this language yet. Switch your learning language from the menu to practise.",
                "الشادوينق لسا ما إله صوت لهاللغة. بدّل لغة التعلّم من القائمة عشان تتدرّب.",
              )}
            </p>
          </div>
        ) : !current || !have ? (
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
            <div className="sh-row" role="group" aria-label={t("Subjects", "المواد")}>
              {subjects.map((group) => (
                <button
                  key={group.name}
                  type="button"
                  className="sh-pill"
                  aria-pressed={group === current}
                  onClick={() => onSubject(group.name)}
                >
                  <bdi>{group.name}</bdi>
                  <small>{group.items.length}</small>
                </button>
              ))}
            </div>
            <div className="sh-head">
              <h2>
                <bdi>{current.name}</bdi>
              </h2>
              <span>
                {t(
                  `${cards(have.total)}, ${have.mastered} mastered`,
                  `${cards(have.total)}، ${have.mastered} متقنة`,
                )}
              </span>
            </div>
            <p className="sh-key">
              <span>
                <i data-shade="3" />
                {t("Mastered", "متقنة")}
              </span>
              <span>
                <i data-shade="1" />
                {t("Started", "بديت فيها")}
              </span>
              <span>
                <i data-shade="0" />
                {t("New", "جديدة")}
              </span>
              <span>
                <i data-shade="1" data-hard />
                {t("Has hard ones", "فيها صعبة")}
              </span>
              <span>{t("Each square is 10 cards", "كل مربّع 10 كروت")}</span>
            </p>
            <div className="sh-subs">
              {current.subs.map((one) => {
                const mine = tally(one.items, marks, today);
                const map = squares(one.items, marks);
                const open = Math.min(size, kind === "mix" ? mine.total : mine[kind]);
                const status = [
                  mine.hard ? t(`${mine.hard} hard`, `${mine.hard} صعبة`) : "",
                  mine.due ? t(`${mine.due} to review`, `${mine.due} للمراجعة`) : "",
                  mine.new ? t(`${mine.new} new`, `${mine.new} جديدة`) : "",
                ].filter(Boolean);
                return (
                  <article
                    key={one.name}
                    className="sh-sub"
                    data-wanted={one.name === wantedSub || undefined}
                    ref={(node) => {
                      if (one.name === wantedSub) wanted.current = node;
                    }}
                  >
                    <h3>
                      <bdi>{one.name}</bdi>
                      <span>{cards(mine.total)}</span>
                    </h3>
                    <div
                      className="sh-map"
                      role="img"
                      aria-label={t(
                        `${mine.mastered} of ${mine.total} mastered`,
                        `${mine.mastered} من ${mine.total} متقنة`,
                      )}
                    >
                      {map.map((square, i) => (
                        <i key={i} data-shade={square.shade} data-hard={square.hard || undefined} />
                      ))}
                    </div>
                    <div className="sh-foot">
                      <span>
                        {status.join(t(", ", "، ")) || t("All up to date", "كلها تمام لهلأ")}
                      </span>
                      <button
                        type="button"
                        className="sh-pill"
                        disabled={!open || starting}
                        aria-label={t(`Start ${one.name}`, `ابدأ ${one.name}`)}
                        onClick={() => onStart(`${current.name} · ${one.name}`, one.items)}
                      >
                        {t("Start", "ابدأ")}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            {current.unsaid > 0 && (
              <p className="sh-left">
                {speech === "de"
                  ? t(
                      `${cards(current.unsaid)} here have no short German sentence to say, so they stay in your flashcards only.`,
                      `${cards(current.unsaid)} هون ما فيها جملة ألمانية قصيرة تنحكى، فبتضل بالفلاش كاردز بس.`,
                    )
                  : t(
                      `${cards(current.unsaid)} here have no short English sentence to say, so they stay in your flashcards only.`,
                      `${cards(current.unsaid)} هون ما فيها جملة إنجليزية قصيرة تنحكى، فبتضل بالفلاش كاردز بس.`,
                    )}
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}

function End({
  lang,
  speech,
  results,
  seconds,
  onAgain,
  onHome,
}: {
  lang: Lang;
  speech: ShadowLang;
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
  const tip = top ? soundTip(top, speech) : null;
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
              <bdi dir="ltr" lang={speech}>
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
