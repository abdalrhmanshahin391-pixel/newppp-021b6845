import { useMemo, useState } from "react";
import { Check, ChevronDown, Minus, Search } from "lucide-react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import { tally, type Marks, type Tally } from "@/lib/shadowing/progress";

export type SubGroup = { id: string; name: string; items: ShadowItem[] };
export type SubjectGroup = { name: string; subs: SubGroup[]; items: ShadowItem[]; unsaid: number };

/**
 * The learner's whole board, like the flashcards page's picker: search, tick a subject or open it
 * and tick some of its sub-subjects, from as many subjects as they like. Nothing ticked is all.
 */
export function ShadowPicker({
  lang,
  subjects,
  picked,
  marks,
  today,
  onPick,
}: {
  lang: "en" | "ar";
  subjects: SubjectGroup[];
  picked: Set<string>;
  marks: Marks;
  today: number;
  onPick: (next: Set<string>) => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [query, setQuery] = useState("");
  // What is ticked already is open; a board nobody ticked yet opens on its first subject.
  const [open, setOpen] = useState<Set<string>>(() => {
    const ticked = subjects.filter((group) => group.subs.some((one) => picked.has(one.id)));
    return new Set((ticked.length ? ticked : subjects.slice(0, 1)).map((group) => group.name));
  });

  const wanted = query.trim().toLowerCase();
  const list = useMemo(
    () =>
      subjects.flatMap((group) => {
        if (!wanted || group.name.toLowerCase().includes(wanted)) return [group];
        const subs = group.subs.filter((one) => one.name.toLowerCase().includes(wanted));
        return subs.length ? [{ ...group, subs }] : [];
      }),
    [subjects, wanted],
  );

  const set = (ids: string[], on: boolean) => {
    const next = new Set(picked);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    onPick(next);
  };
  const cards = (n: number) => t(`${n} ${n === 1 ? "card" : "cards"}`, `${n} كرت`);
  const status = (mine: Tally) =>
    [
      mine.hard ? t(`${mine.hard} hard`, `${mine.hard} صعبة`) : "",
      mine.due ? t(`${mine.due} to review`, `${mine.due} للمراجعة`) : "",
      mine.mastered ? t(`${mine.mastered} mastered`, `${mine.mastered} متقنة`) : "",
    ].filter(Boolean);
  const comma = t(", ", "، ");

  return (
    <div className="sh-picker">
      <div className="sh-find">
        <label>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search subjects", "دوّر على مادة أو قسم")}
            aria-label={t("Search subjects", "دوّر على مادة أو قسم")}
          />
        </label>
        <button
          type="button"
          className="sh-pill"
          aria-pressed={picked.size === 0}
          onClick={() => onPick(new Set())}
        >
          {t("All subjects", "كل المواد")}
        </button>
      </div>
      {list.length === 0 && (
        <p className="sh-none">{t("Nothing matches that.", "ما في إشي بهالاسم.")}</p>
      )}
      {list.map((group) => {
        const whole = subjects.find((one) => one.name === group.name) ?? group;
        const ids = whole.subs.map((one) => one.id);
        const on = ids.filter((id) => picked.has(id)).length;
        const all = on === ids.length;
        const isOpen = Boolean(wanted) || open.has(group.name);
        const mine = tally(whole.items, marks, today);
        return (
          <section key={group.name} className="sh-subject" data-on={on > 0 || undefined}>
            <header>
              <button
                type="button"
                className="sh-box"
                role="checkbox"
                aria-checked={all ? true : on ? "mixed" : false}
                aria-label={t(`Pick all of ${group.name}`, `اختار كل ${group.name}`)}
                onClick={() => set(ids, !all)}
              >
                <span>
                  {all ? (
                    <Check strokeWidth={3.5} aria-hidden="true" />
                  ) : on ? (
                    <Minus strokeWidth={3.5} aria-hidden="true" />
                  ) : null}
                </span>
              </button>
              <button
                type="button"
                className="sh-name"
                aria-expanded={isOpen}
                onClick={() => {
                  const next = new Set(open);
                  if (!next.delete(group.name)) next.add(group.name);
                  setOpen(next);
                }}
              >
                <span>
                  <b>
                    <bdi>{group.name}</bdi>
                  </b>
                  <small>
                    {[
                      cards(whole.items.length),
                      on
                        ? t(`${on} of ${ids.length} picked`, `اخترت ${on} من ${ids.length}`)
                        : t(
                            `${ids.length} ${ids.length === 1 ? "sub-subject" : "sub-subjects"}`,
                            ids.length === 1 ? "قسم واحد" : `${ids.length} أقسام`,
                          ),
                    ].join(comma)}
                  </small>
                </span>
                <Known mine={mine} />
                <ChevronDown aria-hidden="true" />
              </button>
            </header>
            {isOpen && (
              <ul>
                {group.subs.map((one) => {
                  const ticked = picked.has(one.id);
                  const has = tally(one.items, marks, today);
                  return (
                    <li key={one.id}>
                      <button
                        type="button"
                        className="sh-one"
                        role="checkbox"
                        aria-checked={ticked}
                        onClick={() => set([one.id], !ticked)}
                      >
                        <span className="sh-box" aria-hidden="true">
                          <span>{ticked && <Check strokeWidth={3.5} />}</span>
                        </span>
                        <span>
                          <b>
                            <bdi>{one.name}</bdi>
                          </b>
                          <small>{[cards(has.total), ...status(has)].join(comma)}</small>
                        </span>
                        <Known mine={has} />
                      </button>
                    </li>
                  );
                })}
                {whole.unsaid > 0 && !wanted && (
                  <li className="sh-left">
                    {t(
                      `${cards(whole.unsaid)} here have no short sentence to say, so they stay in your flashcards.`,
                      `${cards(whole.unsaid)} هون ما فيها جملة قصيرة تنحكى، فبتضل بالفلاش كاردز.`,
                    )}
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** How much of it is mastered (white) and started (grey), at a glance. */
function Known({ mine }: { mine: Tally }) {
  const part = (n: number) => `${Math.round((n / Math.max(1, mine.total)) * 100)}%`;
  return (
    <span className="sh-known" aria-hidden="true">
      <i style={{ width: part(mine.total - mine.new) }} />
      <i style={{ width: part(mine.mastered) }} />
    </span>
  );
}
