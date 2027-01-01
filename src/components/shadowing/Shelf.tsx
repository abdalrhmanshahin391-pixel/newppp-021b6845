import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import type { Marks } from "@/lib/shadowing/progress";
import {
  EACH,
  HEARD,
  isFinished,
  isTicked,
  SAID,
  tickedIn,
  type Session,
} from "@/lib/shadowing/sets";
import { dateText, lastText } from "@/lib/shadowing/when";
import { plainText } from "./CardText";
import { lightOf, PageLines, SmallPage, TickMark } from "./Pages";
import type { SubjectGroup } from "./ShadowPicker";
import { SideSheet } from "./SideSheet";

type Lang = "en" | "ar";
export const cardsIn = (lang: Lang, n: number) =>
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

const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Which page is on the stage: one of the sessions, or the cards that are due for a review. */
export type PageId = number | "review";
export type StagePage = { id: PageId; items: ShadowItem[]; done: boolean };

/**
 * The sessions as pages beside each other: the one on the stage close by, with its sentences, and
 * the others from afar. A tap on another brings it here; a tap on this one opens its list of cards.
 */
export function PageStrip({
  lang,
  pages,
  at,
  marks,
  onPick,
  onOpen,
}: {
  lang: Lang;
  pages: StagePage[];
  at: PageId;
  marks: Marks;
  onPick: (id: PageId) => void;
  onOpen: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const box = useRef<HTMLOListElement>(null);
  const here = useRef<HTMLLIElement>(null);
  const settled = useRef(false);
  useLayout(() => {
    const strip = box.current;
    const page = here.current;
    if (!strip || !page) return;
    // The page on the stage stands at the strip's start, with a little of the one before it.
    const [a, b] = [strip.getBoundingClientRect(), page.getBoundingClientRect()];
    const pad = parseFloat(getComputedStyle(strip).scrollPaddingInlineStart) || 0;
    const by = lang === "ar" ? b.right - a.right + pad : b.left - a.left - pad;
    strip.scrollBy({ left: by, behavior: settled.current ? "smooth" : "auto" });
    settled.current = true;
  }, [at, lang, pages.length]);
  const nameOf = (id: PageId) =>
    id === "review" ? t("Review", "مراجعة") : t(`Session ${id + 1}`, `الجلسة ${id + 1}`);

  return (
    <ol className="sh-strip" ref={box} data-one={pages.length === 1 || undefined}>
      {pages.map((page) => {
        const on = page.id === at;
        const of = page.items.length;
        const ticked = tickedIn(page.items, marks);
        // A page half done opens where the learner is, not at its lit top.
        const left = page.items.findIndex((item) => !isTicked(marks[item.key]));
        const from = Math.min(Math.max(0, left - 2), Math.max(0, of - 10));
        return (
          <li key={page.id} ref={on ? here : undefined} data-on={on || undefined}>
            <button
              type="button"
              className="sh-page"
              aria-current={on || undefined}
              aria-label={
                on
                  ? t(
                      `${nameOf(page.id)}: show its ${cardsIn("en", of)}`,
                      `${nameOf(page.id)}: شوف كروتها الـ${of}`,
                    )
                  : nameOf(page.id)
              }
              onClick={() => (on ? onOpen() : onPick(page.id))}
            >
              <span className="sh-folio">
                <b>{page.id === "review" ? t("Review", "مراجعة") : page.id + 1}</b>
                {page.done && page.id !== "review" ? (
                  <Check strokeWidth={2.6} aria-hidden="true" />
                ) : (
                  on && (
                    <bdi dir="ltr">
                      {ticked}/{of}
                    </bdi>
                  )
                )}
              </span>
              {on ? (
                <PageLines
                  key={String(page.id)}
                  lines={page.items.slice(from).map((item) => ({
                    key: item.key,
                    text: item.text,
                    lang: item.lang,
                    light: lightOf(marks[item.key]),
                  }))}
                />
              ) : (
                <SmallPage items={page.items} marks={marks} />
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The cards of the page on the stage, each with its meaning and its tick. */
export function CardsSheet({
  lang,
  speaks,
  name,
  made,
  session,
  items,
  marks,
  starting,
  onTick,
  onSpeakAll,
  onFinish,
  onClose,
}: {
  lang: Lang;
  speaks: boolean;
  name: string;
  /** When the learner made this pick. */
  made: number | null;
  /** Missing for the review, which is no session. */
  session: Session<ShadowItem> | null;
  items: ShadowItem[];
  marks: Marks;
  starting: boolean;
  onTick: (item: ShadowItem, on: boolean) => void;
  onSpeakAll: () => void;
  onFinish: (on: boolean) => void;
  onClose: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const now = Date.now();
  const ticked = tickedIn(items, marks);
  const done = Boolean(session && isFinished(session, marks));
  const facts = [
    t(`${ticked} of ${items.length} right`, `${ticked} من ${items.length} صح`),
    session && session.how & HEARD ? t("heard", "سمعتها") : "",
    session && session.how & SAID ? t("spoken", "حكيتها") : "",
  ].filter(Boolean);
  const dates = [
    made ? [t("Picked", "اخترتها"), dateText(lang, made, now)] : null,
    session?.time ? [t("Started", "بديتها"), dateText(lang, session.time[0], now)] : null,
    session?.time ? [t("Last time", "آخر مرة"), lastText(lang, session.time[1], now)] : null,
  ].filter((one) => one !== null);
  return (
    <SideSheet
      lang={lang}
      title={name}
      about={<p>{facts.join(t(", ", "، "))}</p>}
      onClose={onClose}
      foot={
        session && (
          <>
            {(session.how > 0 || !done) && (
              <button type="button" className="sh-pill" onClick={() => onFinish(!session.how)}>
                {session.how
                  ? t("Not finished yet", "لسا ما خلصتها")
                  : t("I finished it", "خلصتها")}
              </button>
            )}
            {speaks && ticked > 0 && ticked < items.length && (
              <button type="button" className="sh-pill" disabled={starting} onClick={onSpeakAll}>
                {t(`Speak all ${items.length}`, `احكي الـ${items.length} كلهم`)}
              </button>
            )}
          </>
        )
      }
    >
      <ul className="sh-cards">
        {items.map((item) => {
          const on = isTicked(marks[item.key]);
          return (
            <li key={item.key}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                data-light={lightOf(marks[item.key])}
                onClick={() => onTick(item, !on)}
              >
                <span>
                  <bdi dir="ltr" lang={item.lang}>
                    {plainText(item.text)}
                  </bdi>
                  {item.meaning && <small dir="auto">{item.meaning}</small>}
                </span>
                <TickMark />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="sh-hint">
        {speaks
          ? t(
              "A card said right lights up by itself. Tap one you already know to light it by hand.",
              "الكرت اللي بتحكيه صح بيضوي لحاله. واللي بتعرفه من قبل، اضغط عليه وبيضوي.",
            )
          : t("Tap a card you know to light it up.", "اضغط على الكرت اللي بتعرفه وبيضوي.")}
      </p>
      {dates.length > 0 && (
        <dl className="sh-dates">
          {dates.map(([what, when]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>
                <time>{when}</time>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </SideSheet>
  );
}

export type Kept = {
  id: string;
  title: string;
  used: number;
  finished: number;
  of: number;
  /** The cards of the session it stands at. */
  items: ShadowItem[];
};
/** Kept picks shown before "Show all". */
const FEW = 3;

/** The learner's other kept picks: one tap puts one back on the stage, where it was left. */
export function KeptSets({
  lang,
  sets,
  marks,
  onOpen,
}: {
  lang: Lang;
  sets: Kept[];
  marks: Marks;
  onOpen: (id: string) => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [all, setAll] = useState(false);
  const now = Date.now();
  return (
    <section className="sh-kept">
      <h2>{t("Where you left off", "كمّل من وين وقفت")}</h2>
      <ul>
        {(all ? sets : sets.slice(0, FEW)).map((set) => (
          <li key={set.id}>
            <button type="button" onClick={() => onOpen(set.id)}>
              <SmallPage items={set.items} marks={marks} />
              <span>
                <b dir="auto">{set.title}</b>
                <small>
                  {set.finished === set.of
                    ? t("Finished", "خلصت")
                    : set.of === 1
                      ? cardsIn(lang, set.items.length)
                      : t(
                          `${set.finished} of ${sessionsCount("en", set.of)}`,
                          `${set.finished} من ${sessionsCount("ar", set.of)}`,
                        )}
                </small>
              </span>
              <time>{lastText(lang, set.used, now)}</time>
              <ArrowLeft aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {!all && sets.length > FEW && (
        <button type="button" className="sh-link" onClick={() => setAll(true)}>
          {t(`Show all ${sets.length}`, `شوف الـ${sets.length} كلهم`)}
        </button>
      )}
    </section>
  );
}

/** The learner's subjects, each as its own page: what is lit in it is what they can already say. */
export function Subjects({
  lang,
  subjects,
  marks,
  on,
  onPick,
  onChoose,
}: {
  lang: Lang;
  subjects: SubjectGroup[];
  marks: Marks;
  /** The subject on the stage. */
  on: string | null;
  onPick: (name: string) => void;
  onChoose: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  return (
    <section className="sh-subjects">
      <header>
        <h2>{t("Your subjects", "موادك")}</h2>
        <button type="button" className="sh-link" onClick={onChoose}>
          {t("Mix your own", "اختار وخلّط")}
        </button>
      </header>
      <ul>
        {subjects.map((group) => (
          <li key={group.name}>
            <button
              type="button"
              aria-pressed={on === group.name}
              onClick={() => onPick(group.name)}
            >
              <span>
                <SmallPage items={group.items} marks={marks} />
              </span>
              <b dir="auto">{group.name}</b>
              <small>
                {cardsIn(lang, group.items.length)}
                {group.items.length > EACH &&
                  t(
                    `, ${sessionsCount("en", Math.ceil(group.items.length / EACH))}`,
                    `، ${sessionsCount("ar", Math.ceil(group.items.length / EACH))}`,
                  )}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
