import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Search, X } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { learningAfterLearnerChange } from "@/lib/learner-language";
import { SPOKEN_LANGUAGES, type SpokenLanguage } from "@/lib/translate/languages";
import {
  foundLanguages,
  likelyLanguage,
  nextOption,
  regionLanguages,
  suggestedLanguages,
} from "./language-choice";
import { REGIONS } from "./language-facts";
import { LanguageHello } from "./LanguageHello";
import { useDeviceCountry, useDeviceLanguages } from "./useLearnerChoice";
import "./language-sheet.css";

/** How long the chosen language says hello before the list closes. */
const HELLO_MS = 650;

type Props = {
  /** The learner's language; null while they have not chosen one. */
  value: string | null;
  /** Called at once when a language is chosen; the list then closes by itself. */
  onChoose: (code: string) => void;
};

/**
 * «Your language»: a sheet from the bottom on phones, a centred window on wider screens. The card
 * on top already says hello in the likely language (the device's, or the country's for a phone kept
 * in English), one tap away. Under it a few cards, the parts of the world, and one field that finds
 * any language by its name in any writing or by a country, slips forgiven. Whatever is looked at,
 * the card says hello in it. Arrows move, Enter picks, Escape closes. No flags: a language is not a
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
            // A keyboard outside the search (a tablet's, or after a part of the world): the arrows
            // start the list.
            const starts =
              event.target === box.current
                ? nextOption(0, event.key, 2) !== null
                : event.key === "ArrowDown";
            if (!starts || event.target === search.current) return;
            event.preventDefault();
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
          <LanguageFinder
            {...list}
            search={search}
            text={text}
            onDone={() => onOpenChange(false)}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Mounted with the sheet, so every opening starts with an empty search. */
function LanguageFinder({
  value,
  onChoose,
  onDone,
  search,
  text,
}: Props & {
  onDone: () => void;
  search: RefObject<HTMLInputElement | null>;
  text: (en: string, ar: string) => string;
}) {
  const id = useId();
  const ui = useUiLanguage();
  const device = useDeviceLanguages();
  const country = useDeviceCountry();
  const learning = useLearningLanguage();
  const [typed, setTyped] = useState("");
  const [region, setRegion] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<SpokenLanguage | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const optionId = (index: number) => `${id}-${index}`;

  const likely = useMemo(() => likelyLanguage(device, country, value), [device, country, value]);
  const searching = typed.trim() !== "";
  const shown = useMemo(() => {
    if (searching) return foundLanguages(typed);
    return region ? regionLanguages(region) : suggestedLanguages(device, country, value);
  }, [searching, typed, region, device, country, value]);
  const looked = picked ?? shown[at] ?? likely;
  // An English speaker does not learn English here: the word is from the language they would learn.
  const taught =
    learningAfterLearnerChange(looked.code, learning.code, learning.languages) ??
    learning.code ??
    "de";

  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!picked) return;
    const timer = window.setTimeout(() => done.current(), HELLO_MS);
    return () => window.clearTimeout(timer);
  }, [picked]);

  function pick(language: SpokenLanguage) {
    if (picked) return;
    setPicked(language);
    onChoose(language.code);
  }

  function show(next: { typed?: string; region?: string | null }) {
    setTyped(next.typed ?? "");
    if (next.region !== undefined) setRegion(next.region);
    // A part of the world has no first choice: the card keeps the likely language.
    setAt(next.region ? -1 : 0);
    options.current?.scrollTo({ top: 0 });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter and the arrows belong to the keyboard while it is composing a word (Japanese…).
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (shown[at]) pick(shown[at]);
      return;
    }
    // In a word that was typed, left and right move between its letters.
    if (typed && (event.key === "ArrowLeft" || event.key === "ArrowRight")) return;
    const cards = [...(options.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const columns = cards.filter((card) => card.offsetTop === cards[0].offsetTop).length || 1;
    const next =
      at < 0 && nextOption(0, event.key, shown.length) !== null
        ? 0
        : nextOption(at, event.key, shown.length, columns, ui === "ar");
    if (next === null) return;
    event.preventDefault();
    setAt(next);
    cards[next]?.scrollIntoView({ block: "nearest" });
  }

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
          aria-activedescendant={shown[at] ? optionId(at) : undefined}
          placeholder={text("Language or country", "اسم اللغة أو البلد")}
          dir={typed ? "auto" : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={60}
          value={typed}
          onChange={(event) => show({ typed: event.target.value })}
          onKeyDown={onKeyDown}
        />
        {typed && (
          <button
            type="button"
            className="uz-ls-clear"
            aria-label={text("Clear the search", "امسح البحث")}
            onClick={() => {
              show({});
              search.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="uz-ls-hello" data-small={searching || undefined}>
        <LanguageHello
          language={looked}
          taught={taught}
          done={picked !== null}
          action={
            <button
              type="button"
              className="uz-lh-go"
              aria-label={text(`Choose ${looked.en}`, `اختر ${looked.native}`)}
              onClick={() => pick(looked)}
            >
              {picked ? <Check size={20} aria-hidden="true" /> : text("Choose", "اختر")}
            </button>
          }
        />
      </div>
      {!searching && (
        <div
          className="uz-ls-regions"
          role="group"
          aria-label={text("Part of the world", "منطقة من العالم")}
        >
          {[{ id: null, en: "Suggested", ar: "مقترحة" }, ...REGIONS].map((part) => (
            <button
              key={part.en}
              type="button"
              aria-pressed={region === part.id}
              data-region={part.id ?? "suggested"}
              onClick={(event) => {
                show({ region: part.id });
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "center" });
              }}
            >
              {text(part.en, part.ar)}
            </button>
          ))}
        </div>
      )}
      <div className="uz-ls-list" ref={options}>
        <div role="listbox" id={id} aria-label={text("Languages", "اللغات")} className="uz-ls-grid">
          {shown.map((language, index) => (
            <button
              key={language.code}
              type="button"
              role="option"
              id={optionId(index)}
              tabIndex={-1}
              data-value={language.code}
              data-active={index === at || undefined}
              aria-selected={language.code === value}
              // A mouse only passes over: the card on top says hello in it.
              onPointerMove={(event) =>
                event.pointerType === "mouse" && index !== at && !picked && setAt(index)
              }
              onClick={() => {
                setAt(index);
                pick(language);
              }}
              className="uz-ls-card"
            >
              <bdi lang={language.code} dir={language.rtl ? "rtl" : "ltr"}>
                {language.native}
              </bdi>
              {language.en !== language.native && (
                <span lang="en" dir="ltr">
                  {language.en}
                </span>
              )}
              {language.code === value && (
                <Check size={16} className="uz-ls-check" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
        {searching && !shown.length && (
          <p className="uz-ls-none">
            {text("No language found for", "ما لقينا لغة باسم")} <bdi>“{typed.trim()}”</bdi>.{" "}
            {text("Try the name of the country.", "جرّب اسم البلد.")}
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

/** What a learner gets in a language the lessons were not written in, said before they pick it. */
export function WrittenForYouNote({ className }: { className?: string }) {
  const ui = useUiLanguage();
  const others = SPOKEN_LANGUAGES.length - 2;
  return (
    <p className={className}>
      {ui === "ar"
        ? `العربي والإنجليزي جاهزين. الـ${others} لغة الباقية تجريبية: كل صفحة بتنكتب أول مرة تنفتح فيها.`
        : `Arabic and English are ready. The other ${others} are on trial: a page is written the first time it is opened.`}
    </p>
  );
}
