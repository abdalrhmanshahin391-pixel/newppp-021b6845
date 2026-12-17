/**
 * The news inbox in the top bar (the envelope): welcome messages, news and updates that the admin
 * writes in /admin/news and every signed-in learner receives. Pure helpers only (no database), so
 * the header, the admin preview and the tests share one set of rules.
 *
 * Who sees what as new (red):
 *  - The two welcome messages are new for every account until it opens them.
 *  - News and updates are new when they were published after the account was made. Older ones
 *    still show in the list, already read, so a new learner starts with a red 2 and not a pile.
 */

export type SiteNewsKind = "welcome" | "news" | "update";
export type SiteNewsStatus = "draft" | "published";
/** Emith's poses in public/media/home/emith (the welcome cards use them as their picture). */
export const EMITH_POSES = [
  "cheer",
  "teach",
  "idea",
  "wave",
  "stand",
  "laptop",
  "listen",
  "think",
] as const;
export type EmithPose = (typeof EMITH_POSES)[number];

export type SiteNews = {
  id: string;
  kind: SiteNewsKind;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  image_path: string | null;
  art: EmithPose | null;
  link_url: string | null;
  link_label_ar: string | null;
  link_label_en: string | null;
  sort_order: number;
  status: SiteNewsStatus;
  published_at: string | null;
  created_at: string;
  updated_at?: string;
};

/** One row of the inbox as the learner sees it. */
export type InboxItem = SiteNews & {
  /** When it reached this learner: the welcome messages arrive when the account was made. */
  arrived_at: string;
  unread: boolean;
  image_url: string | null;
};

export const NEWS_FIELDS =
  "id, kind, title_ar, title_en, body_ar, body_en, image_path, art, link_url, link_label_ar, link_label_en, sort_order, status, published_at, created_at, updated_at";

/** How many published items the inbox loads (newest first; the welcome pair is always kept). */
export const INBOX_LIMIT = 30;
export const NEWS_IMAGE_BUCKET = "site-news";
export const NEWS_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const NEWS_LIMITS = { title: 140, body: 4000, label: 40, link: 300 } as const;

const time = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
};

/** Whether this item counts as new (red) for an account made at `accountCreatedAt`. */
export function countsAsNew(item: Pick<SiteNews, "kind" | "published_at">, accountCreatedAt: string | null) {
  if (item.kind === "welcome") return true;
  if (!accountCreatedAt) return true;
  return time(item.published_at) >= time(accountCreatedAt);
}

/** Builds the learner's inbox: newest first, the welcome hello above the guide. */
export function buildInbox(
  rows: SiteNews[],
  readIds: Iterable<string>,
  accountCreatedAt: string | null,
  imageUrls: Record<string, string> = {},
): InboxItem[] {
  const read = new Set(readIds);
  return rows
    .filter((row) => row.status === "published")
    .map((row) => {
      const published = row.published_at ?? row.created_at;
      const arrived =
        row.kind === "welcome" && accountCreatedAt && time(accountCreatedAt) > time(published)
          ? accountCreatedAt
          : published;
      return {
        ...row,
        arrived_at: arrived,
        unread: !read.has(row.id) && countsAsNew(row, accountCreatedAt),
        image_url: row.image_path ? (imageUrls[row.image_path] ?? null) : null,
      };
    })
    .sort(
      (a, b) =>
        time(b.arrived_at) - time(a.arrived_at) ||
        a.sort_order - b.sort_order ||
        a.id.localeCompare(b.id),
    );
}

export function unreadCount(items: Pick<InboxItem, "unread">[]) {
  return items.reduce((n, item) => n + (item.unread ? 1 : 0), 0);
}

/** The red badge's text: nothing at 0, the number up to 9, then "9+". */
export function badgeText(count: number) {
  if (count <= 0) return "";
  return count > 9 ? "9+" : String(count);
}

/** The text in the reader's language, or the other one when it was only written in that. */
export function pick(ar: string | null | undefined, en: string | null | undefined, lang: "ar" | "en") {
  const first = (lang === "ar" ? ar : en)?.trim();
  return first || (lang === "ar" ? en : ar)?.trim() || "";
}

/** The direction of a piece of text, from its first strong letter. */
export function textDir(text: string): "rtl" | "ltr" {
  const m = text.match(/[A-Za-z֐-ࣿ]/);
  return m && /[֐-ࣿ]/.test(m[0]) ? "rtl" : "ltr";
}

export type BodyBlock = { type: "p"; text: string } | { type: "list"; items: string[] };

/**
 * The body as paragraphs and lists. The admin writes plain text: an empty line starts a new
 * paragraph, and lines that start with "•", "-" or "*" become a list.
 */
export function bodyBlocks(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", text: para.join("\n") });
    para = [];
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^[•\-*]\s+(.+)$/);
    if (bullet) {
      flush();
      const last = blocks[blocks.length - 1];
      if (last?.type === "list") last.items.push(bullet[1]);
      else blocks.push({ type: "list", items: [bullet[1]] });
    } else if (!line) {
      flush();
    } else {
      para.push(line);
    }
  }
  flush();
  return blocks;
}

/** A short preview of the body for the list: list marks dropped, one line. */
export function previewText(body: string, max = 140) {
  const flat = body
    .replace(/^[ \t]*[•\-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > max ? flat.slice(0, max - 1).trimEnd() + "…" : flat;
}

/** Only a path on this site or an https address can be a card's button. */
export function safeLink(url: string | null | undefined): string | null {
  const value = url?.trim();
  if (!value) return null;
  if (/^\/(?!\/)[^\s]*$/.test(value)) return value;
  if (/^https:\/\/[^\s/]+\.[^\s]+$/i.test(value)) return value;
  return null;
}

/** Arabic counting: one, two, 3 to 10 (plural), 11 and up (singular). */
function arCount(n: number, one: string, two: string, few: string, many: string) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `قبل ${n} ${n <= 10 ? few : many}`;
}

/** "Just now", "5 min ago", "Yesterday", "3 days ago", then the date. */
export function relativeTime(iso: string, lang: "ar" | "en", now = Date.now()) {
  const diff = Math.max(0, now - time(iso));
  const min = Math.floor(diff / 60_000);
  const hours = Math.floor(min / 60);
  const days = Math.floor(hours / 24);
  if (lang === "ar") {
    if (min < 1) return "الآن";
    if (min < 60) return arCount(min, "قبل دقيقة", "قبل دقيقتين", "دقائق", "دقيقة");
    if (hours < 24) return arCount(hours, "قبل ساعة", "قبل ساعتين", "ساعات", "ساعة");
    if (days === 1) return "مبارح";
    if (days < 7) return days === 2 ? "قبل يومين" : `قبل ${days} أيام`;
  } else {
    if (min < 1) return "Just now";
    if (min < 60) return `${min} min ago`;
    if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
  }
  return new Date(time(iso)).toLocaleDateString(lang === "ar" ? "ar-JO" : "en-GB", {
    day: "numeric",
    month: "short",
    year: new Date(time(iso)).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
  });
}

export const KIND_LABEL: Record<SiteNewsKind, { ar: string; en: string }> = {
  welcome: { ar: "ترحيب", en: "Welcome" },
  news: { ar: "خبر", en: "News" },
  update: { ar: "تحديث", en: "Update" },
};
