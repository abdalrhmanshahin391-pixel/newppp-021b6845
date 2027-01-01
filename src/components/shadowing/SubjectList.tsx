import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import type { Marks } from "@/lib/shadowing/progress";
import { tickedIn } from "@/lib/shadowing/sets";
import { cardsIn } from "./count";
import { InkLine } from "./Pages";
import type { SubjectGroup } from "./ShadowPicker";

type Lang = "en" | "ar";
/** With fewer rows than this, looking is quicker than searching. */
const MANY = 7;

/**
 * The flashcards page's subjects, in its order and by its names, one slim row under another. A tap
 * makes a subject ready, and shows its sub-subjects when it has several; a tap on one of those makes
 * that one ready. The line under each row is its progress.
 */
export function SubjectList({
  lang,
  subjects,
  marks,
  on,
  came,
  onPick,
  onSeveral,
}: {
  lang: Lang;
  subjects: SubjectGroup[];
  marks: Marks;
  /** What is ready: a subject's name or a sub-subject's id. */
  on: string | null;
  /** The subject that the learner was sent here with: it is open, and in sight. */
  came: string | null;
  onPick: (from: string) => void;
  /** Missing when there is only one thing to pick. */
  onSeveral?: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(
    () => subjects.find((group) => group.subs.some((one) => one.id === on))?.name ?? null,
  );
  const sent = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!came) return;
    setOpen(came);
    const id = requestAnimationFrame(() => sent.current?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(id);
  }, [came]);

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
  const rows = subjects.reduce((n, group) => n + 1 + group.subs.length, 0);
  const row = (name: string, items: ShadowItem[], id: string, folds?: boolean) => (
    <button
      type="button"
      className="sh-row"
      aria-pressed={on === id}
      aria-expanded={folds === undefined ? undefined : folds}
      aria-label={t(
        `${name}, ${cardsIn("en", items.length)}, ${tickedIn(items, marks)} said right`,
        `${name}، ${cardsIn("ar", items.length)}، ${tickedIn(items, marks)} صح`,
      )}
      onClick={() => {
        if (folds !== undefined) setOpen(folds && on === id ? null : name);
        if (on !== id) onPick(id);
      }}
    >
      <b>
        <bdi>{name}</bdi>
      </b>
      <small>{cardsIn(lang, items.length)}</small>
      {folds !== undefined && <ChevronDown aria-hidden="true" />}
      <InkLine items={items} marks={marks} />
    </button>
  );

  return (
    <section className="sh-list" aria-label={t("Your subjects", "موادك")}>
      {(rows > MANY || onSeveral) && (
        <div className="sh-tools">
          {rows > MANY && (
            <label className="sh-find">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Search subjects and sub-subjects", "دوّر على مادة أو قسم")}
                aria-label={t("Search subjects and sub-subjects", "دوّر على مادة أو قسم")}
              />
            </label>
          )}
          {onSeveral && (
            <button type="button" className="sh-pill" onClick={onSeveral}>
              {t("Pick several", "أكثر من مادة")}
            </button>
          )}
        </div>
      )}
      {list.length === 0 && (
        <p className="sh-none">{t("Nothing matches that.", "ما في إشي بهالاسم.")}</p>
      )}
      <ul>
        {list.map((group) => {
          const whole = subjects.find((one) => one.name === group.name) ?? group;
          const several = whole.subs.length > 1;
          // Found by the name of a sub-subject: it is shown, or nobody would know why it is here.
          const shown = several && (open === group.name || (!!wanted && group !== whole));
          return (
            <li key={group.name} ref={came === group.name ? sent : undefined}>
              {row(group.name, whole.items, group.name, several ? shown : undefined)}
              {shown && (
                <ul>
                  {group.subs.map((one) => (
                    <li key={one.id}>{row(one.name, one.items, one.id)}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
