import { useId, type CSSProperties } from "react";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { spokenLanguage } from "@/lib/translate/languages";
import {
  explanationChoices,
  explanationHint,
  explanationLabel,
  nextExplanationIndex,
  type ExplanationLanguage,
} from "@/lib/explanation-language";

type Ui = "en" | "ar";

/** A long name ("Português (Portugal)") goes on two smaller lines instead of out of its button. */
const LONG: CSSProperties = {
  minWidth: 0,
  fontSize: 13,
  lineHeight: 1.2,
  whiteSpace: "normal",
  overflowWrap: "anywhere",
};

/** Calls are in Arabic or English, whatever language the learner reads the explanations in. */
function hintFor(value: ExplanationLanguage, ui: Ui, live: boolean): string {
  const language = spokenLanguage(value);
  if (!language || value === "ar" || value === "en") return explanationHint(value, ui, live);
  return ui === "ar"
    ? `الشرح المكتوب بلغة ${language.native}. بالمكالمات يوزيوا بتحكي إنجليزي.`
    : `Written explanations are in ${language.en}. In calls, Uzywa speaks English.`;
}

/**
 * "Uzywa explains in": like the learner speaks, the learner's own language («لغتك»), or English. A
 * radio group of two or three, so it works with the keyboard (arrows move, the choice follows
 * focus) and reads well to a screen reader. During a conversation the choice reaches Uzywa straight
 * away; the page's own words tell the learner it applies from her next answer.
 *
 * `segmented` (the free conversation): one track with a black pill that slides under the choice.
 */
export function ExplanationLanguageControl({
  ui = "en",
  live,
  onChange,
  variant = "choice",
}: {
  ui?: Ui;
  /** A conversation is running: the hint says "from her next answer". */
  live: boolean;
  onChange?: (value: ExplanationLanguage) => void;
  variant?: "choice" | "segmented";
}) {
  const segmented = variant === "segmented";
  const { value, setValue } = useExplanationLanguage();
  const { code } = useLearnerLanguage();
  const choices = explanationChoices(code);
  // A choice from before the learner changed their language may not be one of these.
  const at = choices.indexOf(value);
  const labelId = useId();
  const hintId = useId();

  function choose(next: ExplanationLanguage) {
    if (next === value) return;
    setValue(next);
    onChange?.(next);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = nextExplanationIndex(
      index,
      event.key,
      document.documentElement.dir === "rtl",
      choices.length,
    );
    if (target === null) return;
    event.preventDefault();
    const next = choices[target];
    choose(next);
    const group = event.currentTarget.parentElement;
    window.requestAnimationFrame(() =>
      group?.querySelector<HTMLElement>(`[data-value="${next}"]`)?.focus(),
    );
  }

  return (
    <div className={segmented ? "xl-seg-wrap" : "mt-4 w-full max-w-sm text-start"}>
      <p
        id={labelId}
        dir="auto"
        className={segmented ? "xl-seg-label" : "text-[14px] font-semibold text-[var(--pp-muted)]"}
      >
        {ui === "ar" ? "يوزيوا بتشرح بـ" : "Uzywa explains in"}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={hintId}
        className={segmented ? "xl-seg" : "rita-choice mt-2"}
        style={
          segmented
            ? ({
                "--xl-at": at,
                gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))`,
              } as CSSProperties)
            : undefined
        }
      >
        {segmented && at >= 0 && (
          <span
            className="xl-seg-pill"
            aria-hidden="true"
            style={{ width: `calc((100% - 8px) / ${choices.length})` }}
          />
        )}
        {choices.map((option, index) => (
          <button
            key={option}
            type="button"
            role="radio"
            data-value={option}
            aria-checked={value === option}
            tabIndex={index === Math.max(0, at) ? 0 : -1}
            lang={option === "automatic" ? ui : option}
            dir="auto"
            style={explanationLabel(option, ui).length > 12 ? LONG : undefined}
            onClick={() => choose(option)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {explanationLabel(option, ui)}
          </button>
        ))}
      </div>
      <p
        id={hintId}
        dir="auto"
        role="status"
        aria-live="polite"
        className={
          segmented ? "xl-seg-hint" : "mt-2 text-[14px] leading-[1.4] text-[var(--pp-muted)]"
        }
      >
        {hintFor(value, ui, live)}
      </p>
    </div>
  );
}
