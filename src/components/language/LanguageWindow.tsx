import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Search, X } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { isTrial, SPOKEN_LANGUAGES, type SpokenLanguage } from "@/lib/translate/languages";
import { foundLanguages, listedLanguages, nextOption } from "./language-choice";
import { flagOf } from "./language-facts";
import { RoundFlag } from "./RoundFlag";
import { useDeviceCountry, useDeviceLanguages } from "./useLearnerChoice";
import "./language-window.css";

/** How long the filled circle is seen before the window closes. */
const CHOSEN_MS = 260;

export type LanguageOption = {
  code: string;
  /** Its own name, large. */
  name: string;
  /** Its name in the words of the page, small; left out when it is the same. */
  also?: string;
  rtl?: boolean;
  flag?: string | null;
  /** In place of a flag, for a choice that is not a language («Like I speak»). */
  icon?: ReactNode;
};

type ListProps = {
  options: readonly LanguageOption[];
  /** The one chosen now; null while nothing is. */
  value: string | null;
  /** Called at once when one is chosen; the window then closes by itself. */
  onChoose: (code: string) => void;
  /** What a search finds, best first; without it there is no search field. */
  find?: (typed: string) => LanguageOption[];
  /** One quiet line under the list. */
  note?: string;
};

/**
 * The one window every language is chosen in (Settings, the top bar, a new account): a centred
 * window, a sheet from the bottom on phones, with one list. Each row is a circle that fills, a
 * round flag and the language's own name. One tap chooses, saves and closes. It opens at the
 * language chosen now. In the search field the arrows move, Enter chooses, Escape closes.
 */
export function LanguageWindow({
  open,
  onOpenChange,
  onReturnFocus,
  title,
  hint,
  skip = false,
  ...list
}: ListProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the focus goes after closing, when the button that opened it is gone. */
  onReturnFocus?: () => void;
  title: string;
  hint?: string;
  /** A question that can be left without an answer: «Skip» in place of the ×. */
  skip?: boolean;
}) {
  const ui = useUiLanguage();
  const search = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const text = (en: string, ar: string) => (ui === "ar" ? ar : en);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="rita-ex-overlay uz-lw-overlay edith-premium" />
        <Dialog.Content
          ref={box}
          className="rita-ex-window uz-lw edith-premium"
          dir={ui === "ar" ? "rtl" : "ltr"}
          {...(hint ? {} : { "aria-describedby": undefined })}
          onOpenAutoFocus={(event) => {
            // On a phone or a tablet the keyboard would cover half of the list before it was asked for.
            event.preventDefault();
            const typing = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            const first = search.current ?? startOf(box.current);
            (typing ? first : box.current)?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => {
            // A tablet's keyboard, before the search was touched: the arrows start the list.
            if (event.target === search.current || nextOption(0, event.key, 2) === null) return;
            const from = search.current ?? (event.target === box.current && startOf(box.current));
            if (!from) return;
            event.preventDefault();
            from.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (!onReturnFocus) return;
            event.preventDefault();
            onReturnFocus();
          }}
        >
          <div className="uz-lw-head">
            <div>
              <Dialog.Title className="uz-lw-title">{title}</Dialog.Title>
              {hint && <Dialog.Description className="uz-lw-hint">{hint}</Dialog.Description>}
            </div>
            {skip ? (
              <Dialog.Close className="uz-lw-skip">{text("Skip", "تخطّي")}</Dialog.Close>
            ) : (
              <Dialog.Close className="uz-lw-close" aria-label={text("Close", "إغلاق")}>
                <X size={20} aria-hidden="true" />
              </Dialog.Close>
            )}
          </div>
          <LanguageList
            {...list}
            title={title}
            search={search}
            text={text}
            onDone={() => onOpenChange(false)}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Where the keyboard starts in a list without a search: the one chosen now, else the first. */
const startOf = (box: HTMLElement | null) =>
  box?.querySelector<HTMLElement>('[role="option"][tabindex="0"]') ?? null;

/** Mounted with the window, so every opening starts with an empty search. */
function LanguageList({
  options,
  value,
  onChoose,
  find,
  note,
  title,
  search,
  text,
  onDone,
}: ListProps & {
  title: string;
  search: RefObject<HTMLInputElement | null>;
  text: (en: string, ar: string) => string;
  onDone: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      options.findIndex((option) => option.code === value),
    ),
  );
  // The highlight is for the keyboard: a finger or a mouse does not need one before it chooses.
  const [keys, setKeys] = useState(false);
  const rows = useRef<HTMLDivElement>(null);
  const searching = typed.trim() !== "";
  const shown = useMemo(
    () => (searching && find ? find(typed) : options),
    [searching, find, typed, options],
  );
  const chosen = picked ?? value;
  const optionId = (index: number) => `${id}-${index}`;

  // The language chosen now is in view, in the middle when it is far down.
  useLayoutEffect(() => {
    const list = rows.current;
    const row = list?.querySelector<HTMLElement>('[data-chosen="true"]');
    if (list && row && row.offsetTop + row.offsetHeight > list.clientHeight)
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, []);

  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!picked) return;
    const timer = window.setTimeout(() => done.current(), CHOSEN_MS);
    return () => window.clearTimeout(timer);
  }, [picked]);

  function pick(code: string) {
    if (picked) return;
    setPicked(code);
    onChoose(code);
  }

  function type(next: string) {
    setTyped(next);
    setKeys(next.trim() !== "");
    setAt(0);
    rows.current?.scrollTo({ top: 0 });
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    // Enter and the arrows belong to the keyboard while it is composing a word (Japanese…).
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (keys && shown[at]) pick(shown[at].code);
      return;
    }
    // The first press lights up the language chosen now, the next ones move.
    const next = nextOption(at, event.key, shown.length);
    if (next === null) return;
    event.preventDefault();
    const to = keys ? next : at;
    setKeys(true);
    setAt(to);
    document.getElementById(optionId(to))?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      {find && (
        <div className="uz-lw-search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={search}
            type="text"
            role="combobox"
            aria-label={text("Search languages", "ابحث عن لغة")}
            aria-expanded="true"
            aria-controls={id}
            aria-autocomplete="list"
            aria-activedescendant={keys && shown[at] ? optionId(at) : undefined}
            placeholder={text("Search", "ابحث")}
            dir={typed ? "auto" : undefined}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={60}
            value={typed}
            onChange={(event) => type(event.target.value)}
            onKeyDown={onSearchKey}
          />
          {typed && (
            <button
              type="button"
              className="uz-lw-clear"
              aria-label={text("Clear the search", "امسح البحث")}
              onClick={() => {
                type("");
                search.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      <div className="uz-lw-list" ref={rows}>
        <div
          role="listbox"
          id={id}
          aria-label={title}
          onKeyDown={(event) => {
            if (find) return;
            const list = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')];
            const to = nextOption(
              list.indexOf(event.target as HTMLElement),
              event.key,
              list.length,
            );
            if (to === null) return;
            event.preventDefault();
            list[to].focus();
          }}
        >
          {shown.map((option, index) => (
            <button
              key={option.code}
              type="button"
              role="option"
              id={optionId(index)}
              // With a search field the keyboard stays in it; a short list is walked by itself.
              tabIndex={!find && index === at ? 0 : -1}
              data-value={option.code}
              data-active={(keys && index === at) || undefined}
              data-chosen={option.code === chosen}
              aria-selected={option.code === chosen}
              onClick={() => pick(option.code)}
              className="uz-lw-row"
            >
              <span className="uz-lw-radio" aria-hidden="true">
                <Check size={15} strokeWidth={3.2} />
              </span>
              {option.icon ? (
                <span className="uz-flag uz-flag-icon" aria-hidden="true">
                  {option.icon}
                </span>
              ) : (
                <RoundFlag flag={option.flag ?? null} name={option.name} />
              )}
              <span className="uz-lw-names">
                <bdi lang={option.icon ? undefined : option.code} dir={option.rtl ? "rtl" : "ltr"}>
                  {option.name}
                </bdi>
                {option.also && option.also !== option.name && <small>{option.also}</small>}
              </span>
            </button>
          ))}
        </div>
        {searching && !shown.length && (
          <p className="uz-lw-none">
            {text("No language found for", "ما لقينا لغة باسم")} <bdi>“{typed.trim()}”</bdi>.{" "}
            {text("Try the name of the country.", "جرّب اسم البلد.")}
          </p>
        )}
      </div>
      <p role="status" className="sr-only">
        {searching ? text(`${shown.length} found`, `${shown.length} نتيجة`) : ""}
      </p>
      {note && <p className="uz-lw-note">{note}</p>}
    </>
  );
}

const TRIALS = SPOKEN_LANGUAGES.filter(({ code }) => isTrial(code)).length;

/**
 * The window with every language a learner can speak, the most common first (BY_USE), for «Your
 * language» and for the language Uzywa explains in (`before` adds its «Like I speak»).
 */
export function SpokenLanguageWindow({
  before,
  ...rest
}: Omit<Parameters<typeof LanguageWindow>[0], "options" | "find" | "note"> & {
  before?: LanguageOption;
}) {
  const ui = useUiLanguage();
  const device = useDeviceLanguages();
  const country = useDeviceCountry();
  const { options, find } = useMemo(() => {
    const row = (language: SpokenLanguage): LanguageOption => ({
      code: language.code,
      name: language.native,
      also: language.en,
      rtl: language.rtl,
      flag: flagOf(language.code, country),
    });
    const all = listedLanguages(device, country).map(row);
    return {
      options: before ? [before, ...all] : all,
      find: (typed: string) => foundLanguages(typed).map(row),
    };
  }, [before, device, country]);
  return (
    <LanguageWindow
      {...rest}
      options={options}
      find={find}
      note={
        ui === "ar"
          ? `العربي والإنجليزي جاهزين. الـ${TRIALS} لغة الباقية تجريبية: كل صفحة بتنكتب أول مرة تنفتح فيها.`
          : `Arabic and English are ready. The other ${TRIALS} are on trial: a page is written the first time it is opened.`
      }
    />
  );
}
