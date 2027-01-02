import type { ShadowItem } from "@/lib/shadowing/cards";
import type { Marks } from "@/lib/shadowing/progress";
import { HEARD, isFinished, isTicked, SAID, tickedIn, type Session } from "@/lib/shadowing/sets";
import { dateText, lastText } from "@/lib/shadowing/when";
import { plainText } from "./CardText";
import { lightOf, TickMark } from "./Pages";
import { SideSheet } from "./SideSheet";

type Lang = "en" | "ar";

/** The sentences of the session that is ready, each with its meaning and its tick. */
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
  listenAll,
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
  /** On a phone, where the card has no room for it: every session, one after another. */
  listenAll: { name: string; go: () => void } | null;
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
      {listenAll && (
        <button type="button" className="sh-link is-all is-narrow" onClick={listenAll.go}>
          {listenAll.name}
        </button>
      )}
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
