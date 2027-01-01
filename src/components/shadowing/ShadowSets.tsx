import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Headphones,
  List,
  Mic,
  RotateCcw,
} from "lucide-react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import { standing, type Marks } from "@/lib/shadowing/progress";
import {
  EACH,
  HEARD,
  isFinished,
  isTicked,
  nextOf,
  SAID,
  tickedIn,
  type Session,
} from "@/lib/shadowing/sets";
import { dateText, lastText } from "@/lib/shadowing/when";
import { plainText } from "./CardText";

type Lang = "en" | "ar";
type Way = "listen" | "speak";
/** Sessions shown at once; a bigger set turns its pages. */
const PAGE = 10;
const cardsIn = (lang: Lang, n: number) =>
  lang === "ar" ? `${n} كرت` : `${n} ${n === 1 ? "card" : "cards"}`;

/** "3 sessions", counted the Arabic way: one, two, three to ten, more. */
export const sessionsCount = (lang: Lang, n: number) =>
  lang === "en"
    ? `${n} ${n === 1 ? "session" : "sessions"}`
    : n === 1
      ? "جلسة وحدة"
      : n === 2
        ? "جلستين"
        : `${n} ${n <= 10 ? "جلسات" : "جلسة"}`;

/** When something was made or started, and when it was used last; what is not known is not shown. */
function Dates({
  lang,
  first,
  firstName,
  last,
}: {
  lang: Lang;
  first: number | null | undefined;
  firstName: string;
  last: number | null | undefined;
}) {
  const now = Date.now();
  return (
    <span className="sh-dates">
      {first ? (
        <span>
          <CalendarDays aria-hidden="true" />
          <span>
            {firstName} <time>{dateText(lang, first, now)}</time>
          </span>
        </span>
      ) : null}
      {last ? (
        <span>
          <Clock aria-hidden="true" />
          <span>
            {lang === "ar" ? "آخر مرة" : "Last used"} <time>{lastText(lang, last, now)}</time>
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** A row of the learner's kept sets: one tap goes back to the session they were at. */
export function KeptSets({
  lang,
  sets,
  onOpen,
}: {
  lang: Lang;
  sets: {
    id: string;
    name: string;
    made: number | null;
    used: number;
    finished: number;
    of: number;
  }[];
  onOpen: (id: string) => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  return (
    <section className="sh-kept">
      <h2>{t("Carry on", "كمّل من وين وقفت")}</h2>
      <ul>
        {sets.map((set) => (
          <li key={set.id}>
            <button type="button" onClick={() => onOpen(set.id)}>
              <b dir="auto">{set.name}</b>
              <small>
                {set.finished === set.of
                  ? set.of === 1
                    ? t("Finished", "خلصت")
                    : t("All sessions finished", "خلصت كل الجلسات")
                  : set.of === 1
                    ? t("1 session, not finished yet", "جلسة وحدة، لسا ما خلصت")
                    : t(
                        `${set.finished} of ${sessionsCount("en", set.of)} finished`,
                        `خلصت ${set.finished} من ${sessionsCount("ar", set.of)}`,
                      )}
              </small>
              <span className="sh-known" aria-hidden="true">
                <i />
                <i style={{ width: `${(set.finished / set.of) * 100}%` }} />
              </span>
              <Dates lang={lang} firstName={t("Made", "انعملت")} first={set.made} last={set.used} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One set: its sessions of thirty in a row, the next one open. Each can be listened to or said back
 * as often as the learner likes, and its cards ticked by hand.
 */
export function SetBoard({
  lang,
  speaks,
  name,
  made,
  sessions,
  marks,
  today,
  starting,
  problem,
  last,
  onStart,
  onReview,
  onTick,
  onFinish,
  onBack,
}: {
  lang: Lang;
  /** The learner can be heard in this language here; otherwise the sessions are for listening. */
  speaks: boolean;
  name: string;
  made: number | null;
  sessions: Session<ShadowItem>[];
  marks: Marks;
  today: number;
  /** The microphone is being opened. */
  starting: boolean;
  problem: string | null;
  /** The session they were just in: it stays open unless it is finished now. */
  last: number | null;
  onStart: (way: Way, session: Session<ShadowItem>, items: ShadowItem[]) => void;
  onReview: (way: Way) => void;
  onTick: (item: ShadowItem, on: boolean) => void;
  onFinish: (session: Session<ShadowItem>, on: boolean) => void;
  onBack: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const next = nextOf(sessions, marks);
  const current = sessions.find((one) => one.n === last && !isFinished(one, marks)) ?? next;
  const [open, setOpen] = useState<number | null>(() => current?.n ?? null);
  /** The session whose cards are laid out under it. */
  const [listed, setListed] = useState<number | null>(null);
  const place = (n: number) =>
    Math.max(
      0,
      sessions.findIndex((one) => one.n === n),
    );
  const [page, setPage] = useState(() => Math.floor(place(current?.n ?? 0) / PAGE));
  const pages = Math.ceil(sessions.length / PAGE);
  const shown = sessions.slice(page * PAGE, (page + 1) * PAGE);
  const all = sessions.flatMap((one) => one.items);
  const finished = sessions.filter((one) => isFinished(one, marks)).length;
  const back = all.filter((item) => ["hard", "due"].includes(standing(marks[item.key], today)));

  // The open session is in sight when the page opens far down the list.
  const now = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const node = now.current;
      const top = node ? node.getBoundingClientRect().top + window.scrollY : 0;
      window.scrollTo({ top: top > window.innerHeight * 0.6 ? top - 96 : 0 });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <section className="sh-set">
      <header>
        <button type="button" className="sh-back" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          {t("My subjects", "موادي")}
        </button>
        <h1>
          <bdi>{name}</bdi>
        </h1>
        <p>
          {sessions.length === 1
            ? finished
              ? t("You finished it. You can do it again any time.", "خلصتها. بتقدر تعيدها أي وقت.")
              : t(
                  `${cardsIn(lang, all.length)} in 1 session`,
                  `${cardsIn(lang, all.length)} بجلسة وحدة`,
                )
            : finished === sessions.length
              ? t(
                  "You finished every session. Any of them can be done again.",
                  "خلصت كل الجلسات. بتقدر تعيد أي وحدة فيهم.",
                )
              : t(
                  `${cardsIn(lang, all.length)} in ${sessionsCount("en", sessions.length)}, ${finished} finished`,
                  `${cardsIn(lang, all.length)} على ${sessionsCount("ar", sessions.length)}، خلصت ${finished}`,
                )}
        </p>
        <Dates lang={lang} firstName={t("Made", "انعملت")} first={made} last={null} />
        <span className="sh-path" aria-hidden="true">
          {sessions.map((one) => (
            <i key={one.n} data-done={isFinished(one, marks) || undefined}>
              <i style={{ width: `${(tickedIn(one.items, marks) / one.items.length) * 100}%` }} />
            </i>
          ))}
        </span>
      </header>

      {problem && (
        <p className="sh-note" role="alert">
          {problem}
        </p>
      )}

      {back.length > 0 && (
        <div className="sh-again">
          <RotateCcw aria-hidden="true" />
          <span>
            <b>{t("Review", "مراجعة")}</b>
            <small>
              {t(
                `${cardsIn(lang, back.length)} from here that were hard or are due today`,
                `${cardsIn(lang, back.length)} من هون غلّبوك أو إجا وقتهم اليوم`,
              )}
            </small>
          </span>
          <button
            type="button"
            className="sh-pill"
            onClick={() => onReview("listen")}
            aria-label={t("Listen to the review", "اسمع المراجعة")}
          >
            <Headphones size={18} aria-hidden="true" />
          </button>
          {speaks && (
            <button
              type="button"
              className="sh-pill"
              disabled={starting}
              onClick={() => onReview("speak")}
              aria-label={t("Speak the review", "احكي المراجعة")}
            >
              <Mic size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="sh-turn">
        <h2>{t("Sessions", "الجلسات")}</h2>
        {pages > 1 && (
          <div className="sh-row" role="group" aria-label={t("Which sessions", "أي جلسات")}>
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                className="sh-pill"
                aria-pressed={i === page}
                onClick={() => setPage(i)}
              >
                <bdi dir="ltr">
                  {i * PAGE + 1}–{Math.min(sessions.length, (i + 1) * PAGE)}
                </bdi>
              </button>
            ))}
          </div>
        )}
      </div>

      <ol>
        {shown.map((one) => {
          const ticked = tickedIn(one.items, marks);
          const of = one.items.length;
          const done = isFinished(one, marks);
          const isOpen = open === one.n;
          const left = one.items.filter((item) => !isTicked(marks[item.key]));
          const some = ticked > 0 && left.length > 0;
          return (
            <li key={one.n} ref={isOpen ? now : undefined} data-open={isOpen || undefined}>
              <button
                type="button"
                className="sh-step"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : one.n)}
              >
                <span
                  className="sh-ring"
                  data-done={done || undefined}
                  style={{ "--part": `${(ticked / of) * 100}%` } as React.CSSProperties}
                >
                  <span>{done ? <Check strokeWidth={3} aria-hidden="true" /> : one.n + 1}</span>
                </span>
                <span>
                  <b>
                    {t(`Session ${one.n + 1}`, `الجلسة ${one.n + 1}`)}
                    {done && <em>{t("Finished", "خلصت")}</em>}
                    {one === next && <em data-now>{t("Now", "دورها")}</em>}
                  </b>
                  <small>
                    {[
                      t(`${ticked} of ${of} right`, `${ticked} من ${of} صح`),
                      one.how & HEARD ? t("heard", "سمعتها") : "",
                      one.how & SAID ? t("spoken", "حكيتها") : "",
                    ]
                      .filter(Boolean)
                      .join(t(", ", "، "))}
                  </small>
                  {one.time ? (
                    <Dates
                      lang={lang}
                      firstName={t("Started", "بديتها")}
                      first={one.time[0]}
                      last={one.time[1]}
                    />
                  ) : (
                    <small className="sh-never">
                      {one.how
                        ? t("Its date was not kept", "تاريخها مش محفوظ")
                        : t("Not opened yet", "لسا ما فتحتها")}
                    </small>
                  )}
                </span>
                <ChevronDown aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="sh-inside">
                  <div className="sh-two" data-one={speaks ? undefined : ""}>
                    <button
                      type="button"
                      className="sh-go"
                      onClick={() => onStart("listen", one, one.items)}
                    >
                      <Headphones aria-hidden="true" />
                      <span>
                        {t("Listen", "اسمع")}
                        <small>{cardsIn(lang, of)}</small>
                      </span>
                    </button>
                    {speaks && (
                      <button
                        type="button"
                        className="sh-go is-second"
                        disabled={starting}
                        onClick={() => onStart("speak", one, some ? left : one.items)}
                      >
                        <Mic aria-hidden="true" />
                        <span>
                          {t("Speak", "احكي")}
                          <small>
                            {some
                              ? t(`the ${left.length} left`, `الـ${left.length} اللي ضايلين`)
                              : cardsIn(lang, of)}
                          </small>
                        </span>
                      </button>
                    )}
                  </div>
                  <div className="sh-row">
                    <button
                      type="button"
                      className="sh-pill"
                      aria-expanded={listed === one.n}
                      onClick={() => setListed(listed === one.n ? null : one.n)}
                    >
                      <List size={18} aria-hidden="true" />
                      {listed === one.n
                        ? t("Hide the cards", "خبّي الكروت")
                        : t("Show the cards", "شوف الكروت")}
                    </button>
                    {some && speaks && (
                      <button
                        type="button"
                        className="sh-pill"
                        disabled={starting}
                        onClick={() => onStart("speak", one, one.items)}
                      >
                        {t(`Speak all ${of}`, `احكي الـ${of} كلهم`)}
                      </button>
                    )}
                    {(one.how > 0 || !done) && (
                      <button
                        type="button"
                        className="sh-pill"
                        onClick={() => onFinish(one, !one.how)}
                      >
                        {one.how
                          ? t("Not finished yet", "لسا ما خلصتها")
                          : t("I finished it", "خلصتها")}
                      </button>
                    )}
                  </div>
                  {listed === one.n && (
                    <ul>
                      {one.items.map((item) => {
                        const on = isTicked(marks[item.key]);
                        return (
                          <li key={item.key}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={on}
                              data-hard={(!on && marks[item.key]?.[2]) || undefined}
                              onClick={() => onTick(item, !on)}
                            >
                              <TickMark />
                              <span>
                                <bdi dir="ltr" lang={item.lang}>
                                  {plainText(item.text)}
                                </bdi>
                                {item.meaning && <small>{item.meaning}</small>}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sh-mix">
        {speaks
          ? t(
              `Each session is up to ${EACH} cards. A card said right gets its tick by itself, and a tap ticks it by hand.`,
              `كل جلسة لحد ${EACH} كرت. الكرت اللي بتحكيه صح بينحط عليه صح لحاله، وبكبسة بتحط الصح بإيدك.`,
            )
          : t(
              `Each session is up to ${EACH} cards. Tap a card you know to tick it.`,
              `كل جلسة لحد ${EACH} كرت. اضغط على الكرت اللي بتعرفه عشان تحط عليه صح.`,
            )}
      </p>
    </section>
  );
}

/** The round tick of a card; green when its button is checked. */
export const TickMark = () => (
  <i className="sh-mark" aria-hidden="true">
    <Check strokeWidth={3} />
  </i>
);
