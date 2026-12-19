// «احفظ اللي تعلّمته» (Dec 2026): at the end of a lesson (words, questions, films, a talk lesson)
// or a game like Repeat, the learner picks which words and sentences to keep and where, and they go
// into their flashcards. Every item starts ticked; one already in the chosen sub-subject shows as
// saved and is never added twice. A save counts only once the cards read back from storage
// (lesson-cards.ts), and the list then marks what was saved, so a second tap adds nothing.
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, FolderPlus, Layers } from "lucide-react";
import { CardPlacePicker } from "@/components/rita/CardPlacePicker";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { useCardsVersion } from "@/lib/use-flashcards";
import { same } from "@/lib/study/practice-save";
import {
  lastLessonSubject,
  rememberLessonSubject,
  saveLessonCards,
  savedFronts,
  suggestedPlace,
  type LessonCard,
  type LessonCardKind,
  type LessonCardPlace,
} from "@/lib/lesson-cards";
import "./lesson-card-save.css";

/** A place's name inside a sentence, kept whole when its script differs from the sentence's. */
const where = (place: LessonCardPlace) => `\u2068${place.subject} / ${place.sub}\u2069`;

/** How many items show before «Show all». */
const FIRST_SHOWN = 8;
const KINDS: LessonCardKind[] = ["word", "sentence", "question"];

type Saved = { added: number; already: number; full: boolean } & LessonCardPlace;

export function LessonCardSave({
  cards,
  title,
  heading,
}: {
  /** Everything the lesson taught, in lesson order (see the builders in lesson-cards.ts). */
  cards: LessonCard[];
  /** The lesson's name: the suggested sub-subject. */
  title: string;
  /** Overrides the heading (e.g. a game rather than a lesson). */
  heading?: string;
}) {
  const ar = useUiLanguage() === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const board = useStudySubjects();
  const version = useCardsVersion();
  const [place, setPlace] = useState<LessonCardPlace>(() =>
    suggestedPlace(lastLessonSubject(), title),
  );
  // Unticked items, by their front: a new item (or a new place) starts ticked.
  const [left, setLeft] = useState<Set<string>>(() => new Set());
  const [all, setAll] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState("");

  // What the chosen sub-subject already holds; read again after every save anywhere on the page.
  const there = useMemo(
    () => savedFronts(place),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [place.subject, place.sub, version],
  );
  const isThere = (card: LessonCard) => there.has(same(card.front));
  const picked = cards.filter((card) => !isThere(card) && !left.has(same(card.front)));
  const open = cards.filter((card) => !isThere(card));

  if (!cards.length) return null;

  const groups = KINDS.map((kind) => ({
    kind,
    items: cards.filter((card) => card.kind === kind),
  })).filter((group) => group.items.length);
  const groupName: Record<LessonCardKind, string> = {
    word: t("Words", "كلمات"),
    sentence: t("Sentences", "جمل"),
    question: t("Questions", "أسئلة"),
  };
  // Only the first few show until «Show all»; the cut is across the groups, in order.
  let budget = all ? Infinity : FIRST_SHOWN;
  const shown = groups.map((group) => {
    const items = group.items.slice(0, Math.max(0, budget));
    budget -= items.length;
    return { ...group, items };
  });
  const hidden = cards.length - shown.reduce((n, group) => n + group.items.length, 0);

  function toggle(card: LessonCard, on: boolean) {
    const key = same(card.front);
    setLeft((old) => {
      const next = new Set(old);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function save() {
    if (!picked.length) return;
    setError("");
    board.ensureDestination(place.subject, place.sub);
    const result = saveLessonCards(place, picked);
    if (!result.ok) {
      setError(
        t(
          "The cards weren't saved. The browser may be out of space. Try again.",
          "ما انحفظت البطاقات. ممكن مساحة المتصفح مليانة، جرّب مرة ثانية.",
        ),
      );
      return;
    }
    rememberLessonSubject(place.subject);
    setSaved({ ...result, ...place });
  }

  const allTicked = open.length > 0 && picked.length === open.length;

  return (
    <section
      className="lcs"
      dir={ar ? "rtl" : "ltr"}
      aria-labelledby="lcs-title"
      data-lesson-card-save=""
    >
      <div className="lcs-head">
        <span className="lcs-icon" aria-hidden="true">
          <Layers size={18} />
        </span>
        <div>
          <h2 id="lcs-title" className="lcs-title">
            {heading ?? t("Keep what you learnt", "احفظ اللي تعلّمته")}
          </h2>
          <p className="lcs-hint">
            {t(
              "Pick what to keep, and it goes into your flashcards to review later.",
              "اختار شو بدك تحفظ، وبينحفظ بالفلاش كاردز تبعتك عشان تراجعه بعدين.",
            )}
          </p>
        </div>
      </div>

      <CardPlacePicker
        value={place}
        onChange={(next) => {
          setPlace(next);
          setSaved(null);
        }}
        title={t("Where should they go?", "وين بدك تنحفظ؟")}
        hint={t(
          "A subject and a sub-subject from your flashcards.",
          "موضوع وموضوع فرعي من الفلاش كاردز تبعتك.",
        )}
        chosenLabel={t("They go to", "بتنحفظ في")}
      />

      <fieldset className="lcs-pick">
        <legend className="lcs-legend">
          <span>{t("What to save", "شو بدك تحفظ؟")}</span>
          {open.length > 0 && (
            <button
              type="button"
              className="lcs-all"
              onClick={() =>
                setLeft(allTicked ? new Set(open.map((card) => same(card.front))) : new Set())
              }
            >
              {allTicked ? t("Untick all", "شيل الكل") : t("Tick all", "اختار الكل")}
            </button>
          )}
        </legend>
        {shown.map(
          (group) =>
            group.items.length > 0 && (
              <div key={group.kind} className="lcs-group">
                <p className="lcs-group-name">
                  {groupName[group.kind]}
                  <span dir="ltr">{cards.filter((card) => card.kind === group.kind).length}</span>
                </p>
                <ul>
                  {group.items.map((card) => {
                    const done = isThere(card);
                    return (
                      <li key={`${card.kind}-${card.front}`}>
                        <label className="lcs-item" data-saved={done ? "" : undefined}>
                          <input
                            type="checkbox"
                            checked={done || !left.has(same(card.front))}
                            disabled={done}
                            onChange={(event) => toggle(card, event.target.checked)}
                          />
                          <span className="lcs-item-text">
                            <bdi className="lcs-front" dir="auto">
                              {card.front}
                            </bdi>
                            <bdi className="lcs-back" dir="auto">
                              {card.back.split("\n")[0]}
                            </bdi>
                          </span>
                          {done && (
                            <span className="lcs-tag">
                              <Check size={13} aria-hidden="true" />
                              {t("Saved", "محفوظة")}
                            </span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ),
        )}
        {hidden > 0 && (
          <button type="button" className="lcs-more" onClick={() => setAll(true)}>
            <ChevronDown size={16} aria-hidden="true" />
            {t(`Show all ${cards.length}`, `اعرض الكل (${cards.length})`)}
          </button>
        )}
      </fieldset>

      {saved && (
        <p role="status" className="lcs-done">
          <Check size={16} aria-hidden="true" />
          <span>
            {saved.added
              ? t(
                  `Saved ${saved.added} ${saved.added === 1 ? "card" : "cards"} in ${where(saved)}.`,
                  `انحفظت ${saved.added} بطاقة في «${where(saved)}».`,
                )
              : t(
                  `They were already in ${where(saved)}.`,
                  `كانوا محفوظين من قبل في «${where(saved)}».`,
                )}
            {saved.full
              ? t(
                  " The sub-subject is full, so some were left out.",
                  " الموضوع الفرعي امتلأ، فما انحفظوا كلهم.",
                )
              : ""}
          </span>
        </p>
      )}
      {error && (
        <p role="alert" className="lcs-error">
          {error}
        </p>
      )}

      <div className="lcs-actions">
        {open.length > 0 ? (
          <button
            type="button"
            className="lcs-save"
            disabled={!picked.length}
            onClick={save}
            data-lcs-save=""
          >
            <FolderPlus size={17} aria-hidden="true" />
            {!picked.length
              ? t("Tick what to save", "علّم على اللي بدك تحفظه")
              : picked.length === 1
                ? t("Save 1 card", "احفظ بطاقة وحدة")
                : t(`Save ${picked.length} cards`, `احفظ ${picked.length} بطاقة`)}
          </button>
        ) : (
          !saved && (
            <p className="lcs-all-saved" role="status">
              <Check size={16} aria-hidden="true" />
              {t(
                `All of it is already in ${where(place)}.`,
                `كلّه محفوظ من قبل في «${where(place)}».`,
              )}
            </p>
          )
        )}
        <Link to="/study" className="lcs-open">
          {t("Open flashcards", "افتح الفلاش كاردز")}
        </Link>
      </div>
    </section>
  );
}
