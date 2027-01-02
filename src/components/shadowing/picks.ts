// What the learner picked from their board: whole subjects by name, single sub-subjects by their
// id, and nothing at all for everything. Pure: no DOM.
import { once } from "@/lib/shadowing/cards";
import type { QueueItem } from "./ListenPlayer";
import type { SubjectGroup } from "./ShadowPicker";

export const idOf = (subject: string, sub: string) => `${subject}\n${sub}`;

/** What is picked, on today's board. */
export const subsFrom = (from: string[], subjects: SubjectGroup[]) =>
  subjects
    .map((group) => ({
      ...group,
      subs:
        !from.length || from.includes(group.name)
          ? group.subs
          : group.subs.filter((one) => from.includes(one.id)),
    }))
    .filter((group) => group.subs.length);

export const cardsFrom = (groups: SubjectGroup[]): QueueItem[] =>
  once(
    groups.flatMap((group) =>
      group.subs.flatMap((one) =>
        one.items.map((item) => ({ ...item, from: `${group.name} · ${one.name}` })),
      ),
    ),
  );

/** The ticked sub-subjects that are still on the board: a whole subject by its name. */
export const fromOf = (ticked: Set<string>, subjects: SubjectGroup[]): string[] =>
  subjects.flatMap((group) => {
    const on = group.subs.filter((one) => ticked.has(one.id)).map((one) => one.id);
    return on.length === group.subs.length ? [group.name] : on;
  });

/** The sub-subjects of a pick, as the ticks of the board. */
export const ticksOf = (from: string[], subjects: SubjectGroup[]): Set<string> =>
  new Set(
    from.length ? subsFrom(from, subjects).flatMap((group) => group.subs.map((one) => one.id)) : [],
  );
