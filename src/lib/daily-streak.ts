// The daily streak (السلسلة اليومية), Dec 2026, the owner's request: the flame and count in the top
// bar, the sheet with the month calendar, and the window that pops up when a new day joins the
// streak. A day counts when a signed-in learner opens the site that day (or did any learning on
// it: cards, lessons, talks). Days are the learner's own calendar days, in their own time zone,
// so learning at 1 am in Amman still counts for that night, not for the day before.
//
// Everything here is plain functions on "YYYY-MM-DD" keys, shared by the server and the page.

const DAY_MS = 86_400_000;

/** A time zone the browser and the server both understand; anything else falls back to UTC. */
export function safeTimeZone(tz: unknown): string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(0);
    return tz;
  } catch {
    return "UTC";
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** "YYYY-MM-DD" for a moment, as a calendar day in the given time zone. */
export function localDayKey(moment: Date | number, tz: string): string {
  let format = formatters.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(tz, format);
  }
  const parts = format.formatToParts(moment);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** A day key for a timestamp or a plain date; null when it is not one. */
export function stampDayKey(value: unknown, tz: string): string | null {
  if (typeof value !== "string" || !value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return localDayKey(time, tz);
}

const toTime = (key: string) => Date.parse(`${key}T00:00:00Z`);
const toKey = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The day key n days after (or before, for a negative n) another. */
export function shiftDay(key: string, n: number): string {
  return toKey(toTime(key) + n * DAY_MS);
}

/** How many days in a row end on this day (0 when the day itself is not in the set). */
export function runEndingAt(days: ReadonlySet<string>, key: string): number {
  let count = 0;
  let cursor = key;
  while (days.has(cursor)) {
    count += 1;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}

/** The longest run of days in a row anywhere in the set. */
export function longestRun(days: ReadonlySet<string>): number {
  let best = 0;
  for (const key of days) {
    if (days.has(shiftDay(key, -1))) continue; // not the start of a run
    let length = 0;
    let cursor = key;
    while (days.has(cursor)) {
      length += 1;
      cursor = shiftDay(cursor, 1);
    }
    if (length > best) best = length;
  }
  return best;
}

export type StreakNumbers = {
  /** Days in a row ending today, or ending yesterday while today is still open. */
  current: number;
  /** The longest run ever (never less than the current one). */
  best: number;
  activeToday: boolean;
};

export function streakNumbers(days: ReadonlySet<string>, today: string): StreakNumbers {
  const activeToday = days.has(today);
  const current = runEndingAt(days, activeToday ? today : shiftDay(today, -1));
  return { current, best: Math.max(current, longestRun(days)), activeToday };
}

export type Celebration = {
  /** first: the first day ever; up: the streak grew; restart: a new streak after a gap. */
  kind: "first" | "up" | "restart";
  previous: number;
  current: number;
  /** A new personal best (from two days up: a first day is not a record). */
  record: boolean;
  /** For a restart: how long the streak that ended was. */
  lost: number;
};

/**
 * What the pop-up says when today joins the streak. `before` holds every day counted before
 * today's (today's own key is ignored if it is there).
 */
export function celebrationFor(before: ReadonlySet<string>, today: string): Celebration {
  const earlier = new Set([...before].filter((k) => k < today));
  const previous = runEndingAt(earlier, shiftDay(today, -1));
  const current = previous + 1;
  const bestBefore = longestRun(earlier);
  if (!earlier.size) return { kind: "first", previous: 0, current: 1, record: false, lost: 0 };
  if (previous === 0) {
    const last = [...earlier].sort().at(-1)!;
    return {
      kind: "restart",
      previous: 0,
      current: 1,
      record: false,
      lost: runEndingAt(earlier, last),
    };
  }
  return { kind: "up", previous, current, record: current > bestBefore, lost: 0 };
}

export type CalendarCell = {
  key: string;
  day: number;
  /** Learned on this day. */
  active: boolean;
  /** The day before / after (in the same week row) was also a learning day: the pill joins. */
  joinBefore: boolean;
  joinAfter: boolean;
  today: boolean;
  future: boolean;
};

/**
 * One month as week rows, Sunday first (as in the owner's reference). Empty slots are null.
 * `month` is 1–12.
 */
export function monthGrid(
  year: number,
  month: number,
  days: ReadonlySet<string>,
  today: string,
): (CalendarCell | null)[][] {
  const first = Date.UTC(year, month - 1, 1);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = new Date(first).getUTCDay();
  const rows: (CalendarCell | null)[][] = [];
  let row: (CalendarCell | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= length; d += 1) {
    const key = toKey(first + (d - 1) * DAY_MS);
    const column = row.length;
    const active = days.has(key);
    row.push({
      key,
      day: d,
      active,
      joinBefore: active && column > 0 && d > 1 && days.has(shiftDay(key, -1)),
      joinAfter: active && column < 6 && d < length && days.has(shiftDay(key, 1)),
      today: key === today,
      future: key > today,
    });
    if (row.length === 7) {
      rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push([...row, ...Array.from({ length: 7 - row.length }, () => null)]);
  return rows;
}

/** "3 أيام" / "يومين" / "11 يوم" in Arabic, "3 days" in English. */
export function dayCount(n: number, arabic: boolean): string {
  if (!arabic) return `${n} ${n === 1 ? "day" : "days"}`;
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومين";
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}
