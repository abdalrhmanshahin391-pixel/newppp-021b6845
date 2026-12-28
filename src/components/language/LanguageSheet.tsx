import { useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Search, X } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { isTrial, type SpokenLanguage } from "@/lib/translate/languages";
import { foundLanguages, nextOption, otherLanguages, suggestedLanguages } from "./language-choice";
import { useDeviceLanguages } from "./useLearnerChoice";
import "./language-sheet.css";

type Props = {
  /** The learner's language; null while they have not chosen one. */
  value: string | null;
  onChoose: (code: string) => void;
};

/**
 * «Your language», the whole list: a sheet from the bottom on phones, a centred window on wider
 * screens. The device's own languages are at the top; typing finds any other by its own name, its
 * English name or its code. Arrows move, Enter picks, Escape closes. No flags: a language is not a
 * country.
 */
export function LanguageSheet({
  open,
  onOpenChange,
  onReturnFocus,
  firstTime = false,
  ...list
}: Props & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the focus goes after closing, when the button that opened the list is gone. */
  onReturnFocus?: () => void;
  /** The first step of a new account: it asks, and it can be skipped. */
  firstTime?: boolean;
}) {
  const ui = useUiLanguage();
  const search = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const text = (en: string, ar: string) => (ui === "ar" ? ar : en);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="rita-ex-overlay uz-ls-overlay edith-premium" />
        <Dialog.Content
          ref={box}
          className="rita-ex-window uz-ls edith-premium"
          dir={ui === "ar" ? "rtl" : "ltr"}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // On a phone the keyboard would cover half of the list before it was asked for.
            event.preventDefault();
            const typing = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            (typing ? search.current : box.current)?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => {
            // A tablet's keyboard, before the search was tapped: the arrows start the list.
            if (event.target === box.current && nextOption(0, event.key, 1) !== null)
              search.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (!onReturnFocus) return;
            event.preventDefault();
            onReturnFocus();
          }}
        >
          <div className="uz-ls-head">
            <Dialog.Title className="uz-ls-title">
              {firstTime
                ? text("Which language do you speak?", "شو لغتك؟")
                : text("Your language", "لغتك")}
            </Dialog.Title>
            {firstTime ? (
              <Dialog.Close className="uz-ls-skip">{text("Skip", "تخطّي")}</Dialog.Close>
            ) : (
              <Dialog.Close className="uz-ls-close" aria-label={text("Close", "إغلاق")}>
                <X size={20} aria-hidden="true" />
              </Dialog.Close>
            )}
          </div>
          {firstTime && (
            <p className="uz-ls-lead">
              {text(
                "Lessons are explained in it. You can change it later in Settings.",
                "الدروس بتنشرحلك فيها، وبتقدر تغيّرها بعدين من الإعدادات.",
              )}
            </p>
          )}
          <LanguageList {...list} search={search} text={text} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Mounted with the sheet, so every opening starts with an empty search. */
function LanguageList({
  value,
  onChoose,
  search,
  text,
}: Props & {
  search: RefObject<HTMLInputElement | null>;
  text: (en: string, ar: string) => string;
}) {
  const id = useId();
  const device = useDeviceLanguages();
  const [typed, setTyped] = useState("");
  const suggested = useMemo(() => suggestedLanguages(device, value), [device, value]);
  const others = useMemo(() => otherLanguages(suggested), [suggested]);
  const searching = typed.trim() !== "";
  const shown = useMemo(
    () => (searching ? foundLanguages(typed) : [...suggested, ...others]),
    [searching, typed, suggested, others],
  );
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      suggested.findIndex(({ code }) => code === value),
    ),
  );
  const options = useRef<HTMLDivElement>(null);
  const optionId = (index: number) => `${id}-${index}`;

  function find(next: string) {
    setTyped(next);
    setAt(0);
    options.current?.scrollTo({ top: 0 });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter and the arrows belong to the keyboard while it is composing a word (Japanese…).
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (shown[at]) onChoose(shown[at].code);
      return;
    }
    const next = nextOption(at, event.key, shown.length);
    if (next === null) return;
    event.preventDefault();
    setAt(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  }

  const row = (language: SpokenLanguage, index: number) => (
    <button
      key={language.code}
      type="button"
      role="option"
      id={optionId(index)}
      tabIndex={-1}
      data-value={language.code}
      data-active={index === at || undefined}
      aria-selected={language.code === value}
      onClick={() => onChoose(language.code)}
      className="uz-ls-row"
    >
      <span className="uz-ls-names">
        <bdi lang={language.code} dir={language.rtl ? "rtl" : "ltr"} className="uz-ls-native">
          {language.native}
        </bdi>
        {language.en !== language.native && (
          <span lang="en" dir="ltr" className="uz-ls-en">
            {language.en}
          </span>
        )}
      </span>
      {isTrial(language.code) && <TrialMark />}
      {language.code === value && <Check size={20} className="uz-ls-check" aria-hidden="true" />}
    </button>
  );

  return (
    <>
      <div className="uz-ls-search">
        <Search size={18} aria-hidden="true" />
        <input
          ref={search}
          type="text"
          role="combobox"
          aria-label={text("Search languages", "ابحث عن لغة")}
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={shown.length ? optionId(at) : undefined}
          placeholder={text("Search languages", "ابحث عن لغة")}
          dir="auto"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={60}
          value={typed}
          onChange={(event) => find(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {typed && (
          <button
            type="button"
            className="uz-ls-clear"
            aria-label={text("Clear the search", "امسح البحث")}
            onClick={() => {
              find("");
              search.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="uz-ls-list" ref={options}>
        <div role="listbox" id={id} aria-label={text("Languages", "اللغات")}>
          {searching ? (
            shown.map(row)
          ) : (
            <>
              <div role="group" aria-labelledby={`${id}-suggested`}>
                <p id={`${id}-suggested`} className="uz-ls-group">
                  {text("Suggested", "مقترحة")}
                </p>
                {suggested.map(row)}
              </div>
              <div role="group" aria-labelledby={`${id}-others`}>
                <p id={`${id}-others`} className="uz-ls-group">
                  {text("More languages", "لغات أكثر")}
                </p>
                {others.map((language, index) => row(language, suggested.length + index))}
              </div>
            </>
          )}
        </div>
        {searching && !shown.length && (
          <p className="uz-ls-none">
            {text("No language found for", "ما لقينا لغة باسم")} <bdi>“{typed.trim()}”</bdi>.{" "}
            {text("Try its name in English.", "جرّب اسمها بالإنجليزي.")}
          </p>
        )}
      </div>
      <p role="status" className="sr-only">
        {searching ? text(`${shown.length} found`, `${shown.length} نتيجة`) : ""}
      </p>
      <WrittenForYouNote className="uz-ls-note" />
    </>
  );
}

/** Beside a language whose translations have not passed the quality marks yet. */
export function TrialMark() {
  const ui = useUiLanguage();
  return <span className="uz-ls-trial">{ui === "ar" ? "تجريبي" : "Trial"}</span>;
}

/** What a learner gets in a language the lessons were not written in, said before they pick it. */
export function WrittenForYouNote({ className }: { className?: string }) {
  const ui = useUiLanguage();
  return (
    <p className={className}>
      {ui === "ar"
        ? "غير العربي والإنجليزي: يوزيوا بتكتب الشرح بلغتك أول مرة تنفتح فيها الصفحة. «تجريبي»: في جمل ممكن تكون لسا مش طبيعية. القوائم والمكالمات بالإنجليزي."
        : "In languages other than Arabic and English, Uzywa writes the explanations the first time a page is opened. Trial means some sentences may still sound unnatural. Menus and calls are in English."}
    </p>
  );
}
