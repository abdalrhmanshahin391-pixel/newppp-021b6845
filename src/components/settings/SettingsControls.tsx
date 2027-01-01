import { useId, type ComponentProps, type ReactNode, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronRight, Loader2, X, type LucideIcon } from "lucide-react";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import "./settings-rows.css";

/** A white group of rows, with a small title above it and a quiet line under it when needed. */
export function SettingsGroup({
  id,
  title,
  action,
  note,
  children,
}: {
  id?: string;
  title?: string;
  /** One quiet button at the end of the title's line. */
  action?: ReactNode;
  note?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section className="set-group" id={id} aria-labelledby={title ? titleId : undefined}>
      {(title || action) && (
        <div className="set-group-head">
          {title && <h2 id={titleId}>{title}</h2>}
          {action}
        </div>
      )}
      <div className="set-group-rows">{children}</div>
      {note && <p className="set-group-note">{note}</p>}
    </section>
  );
}

type RowProps = {
  /** An icon, or a round flag in `media`. */
  icon?: LucideIcon;
  media?: ReactNode;
  label: ReactNode;
  /** What it is set to now, or one line on what it does. */
  value?: ReactNode;
  /** Right under the value, over the row's whole width (a meter, an error). */
  children?: ReactNode;
  /** At the end of the row: a badge, a button. A row that opens something has a chevron. */
  end?: ReactNode;
  danger?: boolean;
};
type Target = Pick<ComponentProps<typeof Link>, "to" | "search">;

/**
 * One setting: its icon or flag, its name in bold, what it is set to under it, and at the end a
 * chevron (the whole row opens something) or its own button or badge.
 */
export function SettingsRow({
  icon: Icon,
  media,
  label,
  value,
  children,
  end,
  danger,
  onClick,
  link,
  disabled,
  busy,
  popup,
  wrap,
}: RowProps & {
  /** Gets the row itself, so the focus can come back to it. */
  onClick?: (row: HTMLButtonElement) => void;
  link?: Target;
  disabled?: boolean;
  busy?: boolean;
  /** The row opens a window (said to screen readers). */
  popup?: boolean;
  /** On a phone its button goes under the text. */
  wrap?: boolean;
}) {
  const opens = !!onClick || !!link;
  const inside = (
    <>
      <span className="set-row-media">
        {media ?? (Icon && <Icon size={24} strokeWidth={1.75} aria-hidden="true" />)}
      </span>
      <span className="set-row-text">
        <span className="set-row-label">{label}</span>
        {value != null && value !== "" && <span className="set-row-value">{value}</span>}
      </span>
      {(end || opens) && (
        <span className="set-row-end">
          {end}
          {opens &&
            (busy ? (
              <Loader2 size={20} className="settings-spinner" aria-hidden="true" />
            ) : (
              <ChevronRight size={22} className="set-row-chevron" aria-hidden="true" />
            ))}
        </span>
      )}
    </>
  );
  const row = {
    className: wrap ? "set-row set-row-wrap" : "set-row",
    "data-danger": danger || undefined,
  };
  return (
    <div className="set-item">
      {link ? (
        <Link {...(link as ComponentProps<typeof Link>)} {...row}>
          {inside}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          {...row}
          onClick={(event) => onClick(event.currentTarget)}
          disabled={disabled || busy}
          aria-busy={busy || undefined}
          aria-haspopup={popup ? "dialog" : undefined}
        >
          {inside}
        </button>
      ) : (
        <div {...row}>{inside}</div>
      )}
      {children && <div className="set-item-more">{children}</div>}
    </div>
  );
}

/** The window a row opens to change one thing. Near the top, so a tablet's keyboard stays clear of it. */
export function SettingsWindow({
  open,
  onClose,
  title,
  hint,
  busy,
  keep,
  from,
  lang,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  busy?: boolean;
  /** Something was typed: a tap outside does not throw it away. */
  keep?: boolean;
  /** The row that opened it: the focus goes back there. */
  from: RefObject<HTMLElement | null>;
  lang: SettingsLang;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="settings-overlay" />
        <Dialog.Content
          className="rita-app settings-confirm settings-window"
          dir={lang === "ar" ? "rtl" : "ltr"}
          {...(hint ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={(event) => busy && event.preventDefault()}
          onPointerDownOutside={(event) => (busy || keep) && event.preventDefault()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            from.current?.focus({ preventScroll: true });
          }}
        >
          <div className="settings-window-head">
            <Dialog.Title className="settings-confirm-title">{title}</Dialog.Title>
            <Dialog.Close
              className="settings-window-close"
              disabled={busy}
              aria-label={t(lang, "Close", "إغلاق")}
            >
              <X size={20} aria-hidden="true" />
            </Dialog.Close>
          </div>
          {hint && <Dialog.Description className="settings-hint">{hint}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SettingsNotice({
  id,
  kind = "info",
  children,
}: {
  id?: string;
  kind?: "success" | "error" | "info";
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className="settings-notice"
      data-kind={kind}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}
export function SettingsLoading({ lang }: { lang: SettingsLang }) {
  return (
    <div className="settings-loading" role="status">
      <Loader2 size={20} className="settings-spinner" aria-hidden="true" />
      {t(lang, "Loading your details…", "جاري تحميل معلوماتك…")}
    </div>
  );
}
export function SettingsFailure({ lang, onRetry }: { lang: SettingsLang; onRetry: () => void }) {
  return (
    <SettingsNotice kind="error">
      <p>
        {t(
          lang,
          "We couldn’t load these details. Please try again.",
          "تعذّر تحميل هذه المعلومات. جرّب مرة ثانية.",
        )}
      </p>
      <button type="button" className="settings-button settings-button-secondary" onClick={onRetry}>
        {t(lang, "Try again", "إعادة المحاولة")}
      </button>
    </SettingsNotice>
  );
}
export function SettingsConfirm({
  open,
  onClose,
  title,
  children,
  busy,
  onConfirm,
  confirmLabel,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  busy?: boolean;
  onConfirm: () => void;
  confirmLabel: string;
  lang: SettingsLang;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="settings-overlay" />
        <Dialog.Content
          className="rita-app settings-confirm"
          dir={lang === "ar" ? "rtl" : "ltr"}
          role="alertdialog"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <Dialog.Title className="settings-confirm-title">{title}</Dialog.Title>
          <Dialog.Description asChild>
            <div className="settings-confirm-copy">{children}</div>
          </Dialog.Description>
          <div className="settings-actions">
            <button
              type="button"
              className="settings-button settings-button-secondary"
              disabled={busy}
              onClick={onClose}
            >
              {t(lang, "Go back", "رجوع")}
            </button>
            <button
              type="button"
              className="settings-button settings-button-danger"
              disabled={busy}
              onClick={onConfirm}
            >
              {busy && <Loader2 size={16} className="settings-spinner" aria-hidden="true" />}
              {busy ? t(lang, "Working…", "جاري التنفيذ…") : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
