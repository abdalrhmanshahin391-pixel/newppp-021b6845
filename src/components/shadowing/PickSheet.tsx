import { useMemo, useState } from "react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import { tally, type Kind, type Marks } from "@/lib/shadowing/progress";
import { InkLine } from "./Pages";
import { ShadowPicker, type SubjectGroup } from "./ShadowPicker";
import { cardsIn } from "./count";
import { SideSheet } from "./SideSheet";
import { cardsFrom, fromOf, subsFrom } from "./picks";

const KINDS: Kind[] = ["mix", "hard", "due", "new"];

/** A pick of several things that the learner started before. */
export type KeptPick = { id: string; name: string; state: string; items: ShadowItem[] };

/** Picks several subjects, single sub-subjects, or only the hard, due or new cards among them. */
export function PickSheet({
  lang,
  subjects,
  picked,
  kind: before,
  kinds,
  marks,
  today,
  kept,
  onKept,
  onReady,
  onClose,
}: {
  lang: "en" | "ar";
  subjects: SubjectGroup[];
  picked: Set<string>;
  kind: Kind;
  kinds: Record<Kind, string>;
  marks: Marks;
  today: number;
  kept: KeptPick[];
  onKept: (id: string) => void;
  onReady: (ticked: Set<string>, kind: Kind) => void;
  onClose: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [ticked, setTicked] = useState(picked);
  const [kind, setKind] = useState<Kind>(before);
  const have = useMemo(
    () => tally(cardsFrom(subsFrom(fromOf(ticked, subjects), subjects)), marks, today),
    [ticked, subjects, marks, today],
  );
  const amount = kind === "mix" ? have.total : have[kind];
  const some = fromOf(ticked, subjects).length > 0;
  return (
    <SideSheet
      lang={lang}
      title={t("Pick several", "أكثر من مادة")}
      onClose={onClose}
      foot={
        <button
          type="button"
          className="sh-go"
          disabled={!amount}
          onClick={() => onReady(ticked, kind)}
        >
          {amount
            ? t(`Use these ${amount}`, `جهّز الـ${amount} كرت`)
            : t("Nothing here right now", "ما في إشي هون هلأ")}
        </button>
      }
    >
      {kept.length > 0 && (
        <section className="sh-kept">
          <h3>{t("Your picks from before", "اخترتها من قبل")}</h3>
          <ul>
            {kept.map((one) => (
              <li key={one.id}>
                <button type="button" className="sh-row" onClick={() => onKept(one.id)}>
                  <b>
                    <bdi>{one.name}</bdi>
                  </b>
                  <small>{one.state}</small>
                  <InkLine items={one.items} marks={marks} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ShadowPicker
        lang={lang}
        subjects={subjects}
        picked={ticked}
        marks={marks}
        today={today}
        onPick={setTicked}
      >
        {have.hard + have.due > 0 || kind !== "mix" ? (
          <div className="sh-kinds" role="group" aria-label={t("Which cards", "أي كروت")}>
            {KINDS.filter((k) => k === "mix" || k === kind || have[k]).map((k) => (
              <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>
                {kinds[k]}
                {k !== "mix" && <small>{have[k]}</small>}
              </button>
            ))}
          </div>
        ) : null}
      </ShadowPicker>
      <p className="sh-hint">
        {some ? (
          <button type="button" className="sh-link" onClick={() => setTicked(new Set())}>
            {t("Take all the ticks off", "شيل كل الاختيارات")}
          </button>
        ) : (
          t(
            `Nothing ticked means everything: ${cardsIn("en", have.total)}.`,
            `إذا ما اخترت إشي، بتطلعلك كل كروتك: ${cardsIn("ar", have.total)}.`,
          )
        )}
      </p>
    </SideSheet>
  );
}
