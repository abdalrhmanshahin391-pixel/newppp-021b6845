import { useMemo, useRef, useState, type ReactNode } from "react";
import { Mic } from "lucide-react";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsControls";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { VOICE_SESSION_ERROR, useLearningLanguage } from "@/hooks/useLearningLanguage";
import { explanationLabel } from "@/lib/explanation-language";
import { flagCountryFor } from "@/lib/language-flags";
import { learnableLanguages } from "@/lib/learner-language";
import { languageLabel } from "@/lib/learning-language";
import { spokenLanguage } from "@/lib/translate/languages";
import { LanguageWindow, SpokenLanguageWindow, type LanguageOption } from "./LanguageWindow";
import { flagOf } from "./language-facts";
import { RoundFlag } from "./RoundFlag";
import { useDeviceCountry, useLearnerChoice } from "./useLearnerChoice";
import { useUiLanguage } from "./useUiLanguage";

/*
 * The languages as settings rows (Settings, and the card that asks for the learning language): the
 * flag, what the row is, the language it is set to, and the window that changes it. Each saves on
 * its own, the moment it is picked.
 */

const useText = () => {
  const ui = useUiLanguage();
  return (en: string, ar: string) => (ui === "ar" ? ar : en);
};

/** A language's own name in its own letters and direction. */
function Name({ code, children }: { code: string; children: ReactNode }) {
  return (
    <bdi lang={code} dir={spokenLanguage(code)?.rtl ? "rtl" : "ltr"}>
      {children}
    </bdi>
  );
}

/** A row's window; closing it puts the focus back on the row (Safari does not focus what is tapped). */
function useRowWindow() {
  const [open, setOpen] = useState(false);
  const from = useRef<HTMLElement | null>(null);
  return {
    open,
    setOpen,
    show: (row: HTMLElement) => {
      from.current = row;
      setOpen(true);
    },
    back: () => from.current?.focus({ preventScroll: true }),
  };
}

/** What changed, for a screen reader; the row itself shows it. */
const Said = ({ children }: { children: string }) => (
  <p role="status" aria-live="polite" className="sr-only">
    {children}
  </p>
);

/**
 * «لغتك»: the language the learner speaks. Lessons, books and translations come in it, and so do
 * Uzywa's explanations until they pick another one for them.
 */
export function YourLanguageRow({ firstTime = false }: { firstTime?: boolean }) {
  const text = useText();
  const country = useDeviceCountry();
  const { code, chosen, choose, announce, busy } = useLearnerChoice();
  const { open, setOpen, show, back } = useRowWindow();
  const unasked = firstTime && !chosen;
  const language = spokenLanguage(code)!;
  const title = text("Your language", "لغتك");
  return (
    <>
      <SettingsRow
        media={<RoundFlag flag={flagOf(code, country)} name={language.native} />}
        label={title}
        value={
          unasked ? (
            text("Choose the language you speak", "اختار اللغة اللي بتحكيها")
          ) : (
            <Name code={code}>{language.native}</Name>
          )
        }
        popup
        disabled={busy}
        onClick={show}
      />
      <Said>{announce}</Said>
      <SpokenLanguageWindow
        open={open}
        onOpenChange={setOpen}
        onReturnFocus={back}
        title={title}
        value={unasked ? null : code}
        onChoose={(next) => {
          if (next !== code || !chosen) void choose(next);
        }}
      />
    </>
  );
}

/** «يوزيوا بتشرح بـ»: the language of Uzywa's own answers; the same setting as in a conversation. */
export function ExplainsInRow() {
  const ui = useUiLanguage();
  const text = useText();
  const country = useDeviceCountry();
  const { value, setValue } = useExplanationLanguage();
  const { open, setOpen, show, back } = useRowWindow();
  const title = text("Uzywa explains in", "يوزيوا بتشرح بـ");
  const language = spokenLanguage(value);
  const automatic = useMemo<LanguageOption>(
    () => ({
      code: "automatic",
      name: explanationLabel("automatic", ui),
      also:
        ui === "ar"
          ? "يوزيوا بترد باللغة اللي بتحكي فيها"
          : "Uzywa answers in the language you speak",
      rtl: ui === "ar",
      icon: <Mic size={20} />,
    }),
    [ui],
  );
  return (
    <>
      <SettingsRow
        media={
          language ? (
            <RoundFlag flag={flagOf(value, country)} name={language.native} />
          ) : (
            <span className="uz-flag uz-flag-icon" aria-hidden="true">
              <Mic size={20} />
            </span>
          )
        }
        label={title}
        value={
          language ? <Name code={value}>{language.native}</Name> : explanationLabel("automatic", ui)
        }
        popup
        onClick={show}
      />
      <SpokenLanguageWindow
        open={open}
        onOpenChange={setOpen}
        onReturnFocus={back}
        title={title}
        hint={text(
          "Her written answers come in it. In calls she explains in Arabic or English.",
          "أجوبتها المكتوبة بتطلع فيها. بالمكالمات بتشرح بالعربي أو الإنجليزي.",
        )}
        before={automatic}
        value={value}
        onChoose={(next) => next !== value && setValue(next)}
      />
    </>
  );
}

/** «بتتعلّم»: the language being learned. Cards, lessons and conversations follow it. */
export function LearningRow() {
  const ui = useUiLanguage();
  const text = useText();
  const {
    code,
    language,
    languages: all,
    ready,
    pending,
    error,
    setLanguage,
  } = useLearningLanguage();
  // Nobody is taught their own language: an English speaker learns German here (lib/learner-language).
  const { code: learner } = useLearnerLanguage();
  const { open, setOpen, show, back } = useRowWindow();
  const [announce, setAnnounce] = useState("");
  const options = useMemo(
    () =>
      learnableLanguages(learner, all).map((item): LanguageOption => ({
        code: item.code,
        name: item.name_native,
        also: languageLabel(item, ui),
        rtl: item.direction === "rtl",
        flag: flagCountryFor(item),
      })),
    [learner, all, ui],
  );
  const title = text("Learning", "بتتعلّم");

  async function choose(next: string) {
    const to = all.find((item) => item.code === next);
    const done = await setLanguage(next);
    if (!done || !to) return;
    setAnnounce(
      ui === "ar"
        ? `صرت تتعلّم ${to.name_ar}. باقي لغاتك محفوظة.`
        : `Now learning ${to.name_native}. Your other languages stay saved.`,
    );
  }

  return (
    <>
      <SettingsRow
        media={
          <RoundFlag
            flag={language ? flagCountryFor(language) : null}
            name={language?.name_native ?? "?"}
          />
        }
        label={title}
        value={
          !ready ? (
            "…"
          ) : language ? (
            <bdi lang={language.code}>{language.name_native}</bdi>
          ) : (
            text("Choose a language to learn", "اختار لغة تتعلّمها")
          )
        }
        popup
        busy={pending !== null}
        disabled={!ready || !options.length}
        onClick={show}
      >
        {error ? (
          <p role="alert" className="settings-inline-error">
            {error === VOICE_SESSION_ERROR
              ? text(
                  "End your conversation with Uzywa first, then switch language.",
                  "أنهِ محادثتك مع يوزيوا أولاً، ثم بدّل اللغة.",
                )
              : text(
                  "Could not change the language. Try again.",
                  "تعذّر تغيير اللغة. حاول مرة أخرى.",
                )}
          </p>
        ) : null}
      </SettingsRow>
      <Said>{error ? "" : announce}</Said>
      <LanguageWindow
        open={open}
        onOpenChange={setOpen}
        onReturnFocus={back}
        title={title}
        hint={text(
          "Cards, lessons and conversations stay separate for each language.",
          "البطاقات والدروس والمحادثات بتنفصل لكل لغة.",
        )}
        options={options}
        value={code}
        onChoose={(next) => next !== code && void choose(next)}
      />
    </>
  );
}

/** First-time chooser, shown in place of a learning page until a language is picked. */
export function LanguageChooserCard() {
  const text = useText();
  return (
    <div className="set-page">
      <SettingsGroup
        title={text("What do you want to learn?", "شو بدك تتعلم؟")}
        note={text(
          "Anything you already saved moves into the language you pick now. You can change both in Settings.",
          "كل ما حفظته من قبل رح ينتقل للغة اللي بتختارها الآن. بتقدر تغيّر الثنتين من الإعدادات.",
        )}
      >
        <YourLanguageRow firstTime />
        <LearningRow />
      </SettingsGroup>
    </div>
  );
}
