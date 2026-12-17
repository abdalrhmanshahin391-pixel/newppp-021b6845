import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CheckCheck, RotateCw, X } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useSiteNews } from "@/hooks/useSiteNews";
import {
  KIND_LABEL,
  badgeText,
  bodyBlocks,
  pick,
  previewText,
  relativeTime,
  safeLink,
  textDir,
  type EmithPose,
  type InboxItem,
} from "@/lib/site-news";
import "./news-inbox.css";

/**
 * The envelope in the top bar: the learner's news inbox. A red count shows what they have not
 * opened yet (a new account starts with the two welcome messages: a red 2). The inbox opens as a
 * dark card under the envelope (a sheet across the screen on phones): a list of messages, and a
 * message opens in place with its picture, its text and its button. Opening one marks it read.
 *
 * It lives outside the bar's shared white menu panel on purpose: it is the one dark, coloured
 * piece of the bar (the owner asked for a red count), drawn in a portal so nothing in the bar
 * clips it.
 */
export function NewsInbox({
  open,
  onOpenChange,
  compact = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Phone bar: a slightly smaller button. */
  compact?: boolean;
}) {
  const lang = useUiLanguage();
  const ar = lang === "ar";
  const t = (en: string, arText: string) => (ar ? arText : en);
  const inbox = useSiteNews();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();
  const [tab, setTab] = useState<"all" | "new">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const close = useCallback(
    (focusButton = false) => {
      onOpenChange(false);
      if (focusButton) button.current?.focus();
    },
    [onOpenChange],
  );

  // Where the card sits: under the envelope, its far edge lined up with it, inside the screen.
  const measure = useCallback(() => {
    const el = button.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.round(r.bottom + 12);
    const phone = vw < 640;
    const width = phone ? vw - 16 : Math.min(420, vw - 16);
    let left: number;
    if (phone) left = 8;
    else if (ar) left = Math.min(Math.max(8, r.left - 8), vw - width - 8);
    else left = Math.max(8, Math.min(r.right + 8 - width, vw - width - 8));
    setPlace({ top, left, width, maxHeight: Math.max(260, vh - top - 12) });
  }, [ar]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, measure]);

  // A fresh start each time it opens.
  useEffect(() => {
    if (open) {
      setOpenId(null);
      setTab("all");
      const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(frame);
    }
  }, [open]);

  // A press outside or Escape closes it.
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || button.current?.contains(target)) return;
      close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      if (openId) setOpenId(null);
      else close(true);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away, { passive: true });
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("touchstart", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open, openId, close]);

  const count = inbox.unread;
  const badge = badgeText(count);
  const shown = tab === "new" ? inbox.items.filter((item) => item.unread) : inbox.items;
  const current = openId ? inbox.items.find((item) => item.id === openId) ?? null : null;

  function openItem(item: InboxItem) {
    setOpenId(item.id);
    inbox.markRead([item.id]);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(".uz-inbox-back")?.focus());
  }

  const buttonLabel = count
    ? t(`Inbox, ${count} new`, `الرسائل، ${count} ${count === 1 ? "رسالة جديدة" : count <= 10 ? "رسائل جديدة" : "رسالة جديدة"}`)
    : t("Inbox", "الرسائل");

  return (
    <div className="uz-inbox-anchor">
      <button
        ref={button}
        type="button"
        data-rh-trigger
        className="uz-inbox-btn"
        data-compact={compact || undefined}
        data-unread={count > 0 || undefined}
        data-open={open ? "true" : "false"}
        aria-label={buttonLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <EnvelopeIcon />
        {badge && (
          <span key={badge} className="uz-inbox-badge" aria-hidden="true">
            {badge}
          </span>
        )}
      </button>

      {mounted &&
        open &&
        place &&
        createPortal(
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-labelledby={titleId}
            tabIndex={-1}
            dir={ar ? "rtl" : "ltr"}
            lang={lang}
            className="uz-inbox"
            style={{ top: place.top, left: place.left, width: place.width, maxHeight: place.maxHeight }}
          >
            {current ? (
              <InboxDetail item={current} lang={lang} onBack={() => setOpenId(null)} onLeave={() => close()} />
            ) : (
              <>
                <header className="uz-inbox-head">
                  <div className="uz-inbox-heading">
                    <h2 id={titleId} className="uz-inbox-title">
                      {t("Inbox", "صندوق الرسائل")}
                    </h2>
                    <span className="uz-inbox-count" data-zero={count === 0 || undefined}>
                      {count ? t(`${count} new`, `${count} جديد`) : t("All read", "كلها مقروءة")}
                    </span>
                  </div>
                  <div className="uz-inbox-tools">
                    {count > 0 && (
                      <button
                        type="button"
                        className="uz-inbox-markall"
                        aria-label={t("Mark all read", "علّم الكل مقروء")}
                        onClick={() => inbox.markRead(inbox.items.filter((i) => i.unread).map((i) => i.id))}
                      >
                        <CheckCheck size={16} aria-hidden="true" />
                        <span className="uz-inbox-markall-text">{t("Mark all read", "علّم الكل مقروء")}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="uz-inbox-close"
                      aria-label={t("Close", "إغلاق")}
                      onClick={() => close(true)}
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>
                </header>

                <div className="uz-inbox-tabs" role="tablist" aria-label={t("Show", "اعرض")}>
                  {(["all", "new"] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={tab === id}
                      className="uz-inbox-tab"
                      onClick={() => setTab(id)}
                    >
                      {id === "all" ? t("All", "الكل") : t("New", "الجديد")}
                      {id === "new" && count > 0 && <span className="uz-inbox-tab-n">{count}</span>}
                    </button>
                  ))}
                </div>

                <div className="uz-inbox-list" role="list">
                  {inbox.loading ? (
                    [0, 1, 2].map((i) => <div key={i} className="uz-inbox-skeleton" aria-hidden="true" />)
                  ) : inbox.error ? (
                    <div className="uz-inbox-empty" role="alert">
                      <p>{t("We couldn't load your messages.", "ما قدرنا نجيب رسائلك.")}</p>
                      <button type="button" className="uz-inbox-retry" onClick={inbox.retry}>
                        <RotateCw size={15} aria-hidden="true" />
                        {t("Try again", "جرّب مرة ثانية")}
                      </button>
                    </div>
                  ) : shown.length === 0 ? (
                    <div className="uz-inbox-empty">
                      <EmithArt pose="stand" size={64} />
                      <p className="uz-inbox-empty-title">
                        {tab === "new"
                          ? t("You're all caught up", "قرأت كل إشي")
                          : t("No messages yet", "ما في رسائل لسّا")}
                      </p>
                      <p>
                        {t(
                          "News and updates from Uzywa will land here.",
                          "أخبار يوزيوا وتحديثاتها رح توصلك هون.",
                        )}
                      </p>
                    </div>
                  ) : (
                    shown.map((item, index) => (
                      <InboxRow
                        key={item.id}
                        item={item}
                        lang={lang}
                        index={index}
                        onOpen={() => openItem(item)}
                      />
                    ))
                  )}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

function EnvelopeIcon() {
  return (
    <svg className="uz-inbox-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* The letter that peeks out when something is waiting. */}
      <g className="uz-inbox-letter">
        <rect x="6" y="3.5" width="12" height="11" rx="1.6" fill="#fff" stroke="currentColor" strokeWidth="1.5" />
        <path d="M9 7.2h6M9 10h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      <path
        d="M3.5 9.6c0-.6.3-1.1.8-1.4L12 3.9l7.7 4.3c.5.3.8.8.8 1.4v8.6a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V9.6Z"
        fill="#fff"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        className="uz-inbox-back-flap"
      />
      <path
        d="M3.9 9.2 12 14.6l8.1-5.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M4 19.4 10 14M20 19.4 14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function EmithArt({ pose, size }: { pose: EmithPose; size: number }) {
  return (
    <span className="uz-inbox-emith" style={{ width: size, height: size }} aria-hidden="true">
      <img src={`/media/home/emith/emith-${pose}.webp`} alt="" decoding="async" loading="lazy" draggable={false} />
    </span>
  );
}

function InboxRow({
  item,
  lang,
  index,
  onOpen,
}: {
  item: InboxItem;
  lang: "ar" | "en";
  index: number;
  onOpen: () => void;
}) {
  const title = pick(item.title_ar, item.title_en, lang);
  const body = pick(item.body_ar, item.body_en, lang);
  const kind = KIND_LABEL[item.kind][lang];
  const when = relativeTime(item.arrived_at, lang);
  return (
    <div role="listitem" style={{ "--i": Math.min(index, 6) } as CSSProperties}>
      <button
        type="button"
        className="uz-inbox-row"
        data-unread={item.unread || undefined}
        data-kind={item.kind}
        onClick={onOpen}
        aria-label={`${item.unread ? (lang === "ar" ? "جديد: " : "New: ") : ""}${title}`}
      >
        {item.image_url ? (
          <span className="uz-inbox-thumb">
            <img src={item.image_url} alt="" decoding="async" loading="lazy" />
          </span>
        ) : item.art ? (
          <EmithArt pose={item.art} size={52} />
        ) : (
          <span className="uz-inbox-mark" aria-hidden="true">
            {item.kind === "update" ? "↻" : "✦"}
          </span>
        )}
        <span className="uz-inbox-text">
          <span className="uz-inbox-meta">
            <span className="uz-inbox-kind" data-kind={item.kind}>
              {kind}
            </span>
            <span className="uz-inbox-when">{when}</span>
          </span>
          <span className="uz-inbox-row-title" dir={textDir(title)}>
            {title}
          </span>
          {body && (
            <span className="uz-inbox-preview" dir={textDir(body)}>
              {previewText(body)}
            </span>
          )}
        </span>
        {item.unread && <span className="uz-inbox-dot" aria-hidden="true" />}
      </button>
    </div>
  );
}

function InboxDetail({
  item,
  lang,
  onBack,
  onLeave,
}: {
  item: InboxItem;
  lang: "ar" | "en";
  onBack: () => void;
  onLeave: () => void;
}) {
  const ar = lang === "ar";
  const router = useRouter();
  const title = pick(item.title_ar, item.title_en, lang);
  const body = pick(item.body_ar, item.body_en, lang);
  const link = safeLink(item.link_url);
  const label =
    pick(item.link_label_ar, item.link_label_en, lang) || (ar ? "افتح" : "Open");
  const Back = ar ? ArrowRight : ArrowLeft;
  const Go = ar ? ArrowLeft : ArrowRight;
  return (
    <article className="uz-inbox-detail" aria-label={title}>
      <div className="uz-inbox-detail-bar">
        <button type="button" className="uz-inbox-back" onClick={onBack}>
          <Back size={17} aria-hidden="true" />
          {ar ? "كل الرسائل" : "All messages"}
        </button>
      </div>
      <div className="uz-inbox-detail-scroll">
        {item.image_url ? (
          <img className="uz-inbox-hero-img" src={item.image_url} alt="" decoding="async" />
        ) : item.art ? (
          <div className="uz-inbox-hero">
            <img src={`/media/home/emith/emith-${item.art}.webp`} alt="" decoding="async" draggable={false} />
          </div>
        ) : null}
        <p className="uz-inbox-meta">
          <span className="uz-inbox-kind" data-kind={item.kind}>
            {KIND_LABEL[item.kind][lang]}
          </span>
          <span className="uz-inbox-when">{relativeTime(item.arrived_at, lang)}</span>
        </p>
        <h3 className="uz-inbox-detail-title" dir={textDir(title)}>
          {title}
        </h3>
        <div className="uz-inbox-body" dir={textDir(body)}>
          {bodyBlocks(body).map((block, i) =>
            block.type === "p" ? (
              <p key={i}>{block.text}</p>
            ) : (
              <ul key={i}>
                {block.items.map((line, j) => (
                  <li key={j}>{line}</li>
                ))}
              </ul>
            ),
          )}
        </div>
        {link &&
          (link.startsWith("/") ? (
            <a
              href={link}
              className="uz-inbox-cta"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                onLeave();
                router.history.push(link);
              }}
            >
              {label}
              <Go size={17} aria-hidden="true" />
            </a>
          ) : (
            <a href={link} className="uz-inbox-cta" target="_blank" rel="noopener noreferrer">
              {label}
              <Go size={17} aria-hidden="true" />
            </a>
          ))}
      </div>
    </article>
  );
}

/** The same card as the inbox shows it, for the admin's preview (no database). */
export function InboxPreview({ item, lang, view }: { item: InboxItem; lang: "ar" | "en"; view: "row" | "detail" }) {
  return (
    <div className="uz-inbox uz-inbox-static" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      {view === "row" ? (
        <div className="uz-inbox-list" role="list">
          <InboxRow item={item} lang={lang} index={0} onOpen={() => {}} />
        </div>
      ) : (
        <InboxDetail item={item} lang={lang} onBack={() => {}} onLeave={() => {}} />
      )}
    </div>
  );
}
