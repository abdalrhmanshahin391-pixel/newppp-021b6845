// «احفظ»: under the practice in the floating window (a lesson or a book). Questions go to Lecture
// Lab as a small lecture in a sub-subject the learner picks or makes here; cards go to the
// flashcards board (the learning language's board) the same way. Every item starts ticked; the
// learner can untick any. Nothing is reported as saved until it really is.
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, FolderPlus, Loader2 } from "lucide-react";
import { Picker } from "./SavePicker";
import {
  lqAddSubject,
  lqAddSubtopic,
  lqBoard,
  lqSaveStudyQuestions,
} from "@/lib/lecture-lab.functions";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { CARD_LIMIT, readCards, writeCards } from "@/lib/use-flashcards";
import {
  cardFaces,
  newCards,
  picked,
  savedLectureTitle,
  toLectureQuestions,
} from "@/lib/study/practice-save";
import type { StudyCard, StudyMcq } from "@/lib/study/study-practice";
import { useUiLanguage } from "@/components/language/useUiLanguage";

type Source = { title: string; quote: string };
type Done = { text: string; to: "/study/lectures" | "/study" };

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

type Ui = "en" | "ar";
const text = (ui: Ui, en: string, ar: string) => (ui === "ar" ? ar : en);

/** The sub-subject used when none is picked: «عام» in Arabic, "General" in English. */
const generalName = (ui: Ui) => text(ui, "General", "عام");
/** Either language's default sub-subject, so a board made in one language is reused in the other. */
const isGeneral = (name: string) => name === "عام" || name === "General";

function errorText(ui: Ui, cause: unknown) {
  return cause instanceof Error && cause.message
    ? cause.message
    : text(ui, "Saving didn't work. Try again.", "ما زبط الحفظ. جرّب مرة ثانية.");
}

/** "1 card", "5 cards" / «بطاقة»، «5 بطاقات». */
function countWords(ui: Ui, kind: "cards" | "questions", count: number) {
  if (kind === "cards")
    return count === 1
      ? text(ui, "1 card", "بطاقة")
      : text(ui, `${count} cards`, `${count} بطاقات`);
  return count === 1
    ? text(ui, "1 question", "سؤال")
    : text(ui, `${count} questions`, `${count} أسئلة`);
}

export function PracticeSave({
  kind,
  cards,
  questions,
  source,
}: {
  kind: "cards" | "questions";
  cards: StudyCard[];
  questions: StudyMcq[];
  source: Source;
}) {
  const ui = useUiLanguage();
  const items = kind === "cards" ? cards : questions;
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  if (!items.length) return null;
  const label =
    kind === "cards"
      ? text(ui, "Save the cards", "احفظ البطاقات")
      : text(ui, "Save the questions", "احفظ الأسئلة");
  return (
    <section className="st-save" aria-label={label}>
      {done && !open ? (
        <p className="st-save-done" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{done.text}</span>
          <Link to={done.to} className="st-save-link">
            {text(ui, "Open", "افتح")}
          </Link>
          <button type="button" className="st-save-again" onClick={() => setOpen(true)}>
            {text(ui, "Save somewhere else", "احفظ بمكان ثاني")}
          </button>
        </p>
      ) : !open ? (
        <button type="button" className="st-save-open" onClick={() => setOpen(true)}>
          <FolderPlus size={17} aria-hidden="true" />
          {kind === "cards"
            ? text(ui, "Save the cards to Flashcards", "احفظ البطاقات في الفلاش كاردز")
            : text(ui, "Save the questions to Lecture Lab", "احفظ الأسئلة في مختبر المحاضرات")}
        </button>
      ) : kind === "cards" ? (
        <SaveCards
          cards={cards}
          onCancel={() => setOpen(false)}
          onDone={(next) => {
            toast.success(next.text);
            setDone(next);
            setOpen(false);
          }}
        />
      ) : (
        <SaveQuestions
          questions={questions}
          source={source}
          onCancel={() => setOpen(false)}
          onDone={(next) => {
            toast.success(next.text);
            setDone(next);
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}

/** The ticked list: every item starts ticked; one button ticks or unticks them all. */
function Ticks({
  ui,
  labels,
  chosen,
  onChange,
}: {
  ui: Ui;
  labels: { main: string; sub: string }[];
  chosen: Set<number>;
  onChange: (next: Set<number>) => void;
}) {
  const all = chosen.size === labels.length;
  return (
    <fieldset className="st-save-ticks">
      <legend className="st-save-label">
        {text(ui, "What do you want to save?", "شو بدك تحفظ؟")}
        <button
          type="button"
          className="st-save-all"
          onClick={() => onChange(all ? new Set() : new Set(labels.map((_, index) => index)))}
        >
          {all ? text(ui, "Untick all", "شيل الكل") : text(ui, "Tick all", "اختار الكل")}
        </button>
      </legend>
      <ul>
        {labels.map((label, index) => (
          <li key={index}>
            <label className="st-save-tick">
              <input
                type="checkbox"
                checked={chosen.has(index)}
                onChange={(event) => {
                  const next = new Set(chosen);
                  if (event.target.checked) next.add(index);
                  else next.delete(index);
                  onChange(next);
                }}
              />
              <span>
                <span dir="auto" className="st-save-main">
                  {label.main}
                </span>
                {label.sub && (
                  <span dir="auto" className="st-save-sub">
                    {label.sub}
                  </span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function Actions({
  ui,
  kind,
  count,
  busy,
  ready,
  error,
  onCancel,
  onSave,
}: {
  ui: Ui;
  kind: "cards" | "questions";
  count: number;
  busy: boolean;
  ready: boolean;
  error: string;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <>
      {error && (
        <p className="st-save-error" role="alert" dir="auto">
          {error}
        </p>
      )}
      <div className="st-save-actions">
        <button type="button" className="rita-btn rita-btn-quiet" onClick={onCancel}>
          {text(ui, "Cancel", "إلغاء")}
        </button>
        <button
          type="button"
          className="rita-btn rita-btn-primary"
          disabled={!ready || busy || count === 0}
          onClick={onSave}
        >
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {busy
            ? text(ui, "Saving…", "جارٍ الحفظ…")
            : text(
                ui,
                `Save ${countWords(ui, kind, count)}`,
                `احفظ ${countWords(ui, kind, count)}`,
              )}
        </button>
      </div>
    </>
  );
}

/** Shown when a subject is picked but no sub-subject: where the save goes. */
function DefaultNote({ ui }: { ui: Ui }) {
  return (
    <p className="st-save-where">
      {text(
        ui,
        `It'll be saved in «${generalName(ui)}» inside the chosen subject.`,
        "رح ينحفظ في «عام» داخل المادة المختارة.",
      )}
    </p>
  );
}

type Board = {
  subjects: { id: string; name: string }[];
  subtopics: { id: string; subject_id: string; name: string }[];
};

function SaveQuestions({
  questions,
  source,
  onCancel,
  onDone,
}: {
  questions: StudyMcq[];
  source: Source;
  onCancel: () => void;
  onDone: (done: Done) => void;
}) {
  const ui = useUiLanguage();
  const boardFn = useServerFn(lqBoard);
  const addSubjectFn = useServerFn(lqAddSubject);
  const addSubtopicFn = useServerFn(lqAddSubtopic);
  const saveFn = useServerFn(lqSaveStudyQuestions);
  const [board, setBoard] = useState<Board | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [subtopicId, setSubtopicId] = useState("");
  const [chosen, setChosen] = useState(() => new Set(questions.map((_, index) => index)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    // Only the learner's own shelf: the example shelf is read-only.
    const result = (await boardFn()) as {
      subjects: { id: string; name: string; is_example?: boolean }[];
      subtopics: { id: string; subject_id: string; name: string; is_example?: boolean }[];
    };
    const next = {
      subjects: result.subjects.filter((row) => !row.is_example),
      subtopics: result.subtopics.filter((row) => !row.is_example),
    };
    setBoard(next);
    return next;
  }
  useEffect(() => {
    load().catch((cause) => setError(errorText(ui, cause)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subtopics = useMemo(
    () => (board?.subtopics ?? []).filter((row) => row.subject_id === subjectId),
    [board, subjectId],
  );

  async function save() {
    let subtopic = subtopics.find((row) =>
      subtopicId ? row.id === subtopicId : isGeneral(row.name),
    );
    const subject = board?.subjects.find((row) => row.id === subjectId);
    if (!subject || busy) return;
    const ready = toLectureQuestions(picked(questions, chosen), source.quote);
    if (!ready.length) {
      setError(text(ui, "There's no complete question to save.", "ما في سؤال كامل لنحفظه."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!subtopic) {
        const name = generalName(ui);
        const { id } = await addSubtopicFn({ data: { subjectId, name } });
        subtopic = { id, subject_id: subjectId, name };
        const created = subtopic;
        setBoard((old) => old && { ...old, subtopics: [...old.subtopics, created] });
        setSubtopicId(id);
      }
      const result = await saveFn({
        data: {
          subtopicId: subtopic.id,
          title: savedLectureTitle(source.title, source.quote),
          sourceName: source.title.slice(0, 200),
          questions: ready,
        },
      });
      onDone({
        text: text(
          ui,
          `Saved ${countWords(ui, "questions", result.saved)} to «${subject.name} / ${subtopic.name}»`,
          `انحفظ ${countWords(ui, "questions", result.saved)} في «${subject.name} / ${subtopic.name}»`,
        ),
        to: "/study/lectures",
      });
    } catch (cause) {
      setError(errorText(ui, cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="st-save-panel">
      <Ticks
        ui={ui}
        labels={questions.map((q) => ({ main: q.question, sub: q.options[q.answer] ?? "" }))}
        chosen={chosen}
        onChange={setChosen}
      />
      <p className="st-save-where">
        {text(
          ui,
          "They're saved to Lecture Lab, where you can solve them in study or exam mode.",
          "بتنحفظ بمختبر المحاضرات، وبتقدر تحلّها هناك بوضع الدراسة أو الامتحان.",
        )}
      </p>
      {!board && !error ? (
        <p className="st-save-loading" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />{" "}
          {text(ui, "Loading your subjects…", "بنجيب موادك…")}
        </p>
      ) : (
        <div className="st-save-grid">
          <Picker
            label={text(ui, "Subject", "المادة")}
            value={subjectId}
            options={board?.subjects ?? []}
            newLabel={text(ui, "New subject", "مادة جديدة")}
            placeholder={text(ui, "e.g. English Grammar", "مثلاً: English Grammar")}
            onChoose={(id) => {
              setSubjectId(id);
              setSubtopicId("");
            }}
            onCreate={async (name) => {
              const { id } = await addSubjectFn({ data: { name } });
              setBoard((old) => ({
                subjects: [...(old?.subjects ?? []), { id, name }],
                subtopics: old?.subtopics ?? [],
              }));
              setSubjectId(id);
              setSubtopicId("");
            }}
          />
          <Picker
            label={text(ui, "Sub-subject", "المادة الفرعية")}
            value={subtopicId}
            options={subtopics}
            disabled={!subjectId}
            newLabel={text(ui, "New sub-subject", "فرعية جديدة")}
            placeholder={text(ui, "e.g. Present simple", "مثلاً: Present simple")}
            onChoose={setSubtopicId}
            onCreate={async (name) => {
              const { id } = await addSubtopicFn({ data: { subjectId, name } });
              setBoard(
                (old) =>
                  old && {
                    ...old,
                    subtopics: [...old.subtopics, { id, subject_id: subjectId, name }],
                  },
              );
              setSubtopicId(id);
            }}
          />
        </div>
      )}
      {subjectId && !subtopicId && <DefaultNote ui={ui} />}
      <Actions
        ui={ui}
        kind="questions"
        count={chosen.size}
        busy={busy}
        ready={Boolean(subjectId)}
        error={error}
        onCancel={onCancel}
        onSave={() => void save()}
      />
    </div>
  );
}

function SaveCards({
  cards,
  onCancel,
  onDone,
}: {
  cards: StudyCard[];
  onCancel: () => void;
  onDone: (done: Done) => void;
}) {
  const ui = useUiLanguage();
  // The board of the learning language, the same one the flashcards page shows.
  const board = useStudySubjects();
  const [si, setSi] = useState("");
  const [sj, setSj] = useState("");
  const [chosen, setChosen] = useState(() => new Set(cards.map((_, index) => index)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const subject = si === "" ? undefined : board.subjects[Number(si)];
  const sub = sj === "" || !subject ? undefined : subject.subs[Number(sj)];

  function save() {
    if (!subject) return;
    // No sub-subject picked: reuse the subject's default one in either language, else make it.
    const destination =
      sub?.name ?? subject.subs.find((row) => isGeneral(row.name))?.name ?? generalName(ui);
    setBusy(true);
    setError("");
    try {
      board.ensureDestination(subject.name, destination);
      const existing = readCards(subject.name, destination);
      const faces = picked(cards, chosen).map(cardFaces);
      const { add, skipped } = newCards(existing, faces);
      const room = Math.max(0, CARD_LIMIT - existing.length);
      const kept = add.slice(0, room);
      if (!kept.length) {
        setError(
          add.length
            ? text(
                ui,
                `This sub-subject is full (${CARD_LIMIT} cards). Pick another one.`,
                `هالمادة الفرعية مليانة (${CARD_LIMIT} بطاقة). اختار وحدة ثانية.`,
              )
            : text(
                ui,
                "All these cards are already in this place.",
                "كل هالبطاقات موجودة أصلاً بهالمكان.",
              ),
        );
        return;
      }
      const saved = writeCards(subject.name, destination, [
        ...existing,
        ...kept.map((card) => ({ id: newId(), front: card.front, back: card.back })),
      ]);
      if (!saved)
        throw new Error(
          text(
            ui,
            "Couldn't save the cards in the browser's storage.",
            "تعذّر حفظ البطاقات في مساحة تخزين المتصفح.",
          ),
        );
      const parts = [
        text(
          ui,
          `Saved ${countWords(ui, "cards", kept.length)} to «${subject.name} / ${destination}»`,
          `انحفظ ${countWords(ui, "cards", kept.length)} في «${subject.name} / ${destination}»`,
        ),
      ];
      if (skipped)
        parts.push(
          text(
            ui,
            `${skipped} ${skipped === 1 ? "was" : "were"} already there`,
            `${skipped} كانت موجودة`,
          ),
        );
      onDone({ text: parts.join(" · "), to: "/study" });
    } catch (cause) {
      setError(errorText(ui, cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="st-save-panel">
      <Ticks
        ui={ui}
        labels={cards.map((card) => ({ main: card.front, sub: card.back }))}
        chosen={chosen}
        onChange={setChosen}
      />
      <p className="st-save-where">
        {text(
          ui,
          "They're saved to your Flashcards page, in the language you're learning now.",
          "بتنحفظ بصفحة الفلاش كاردز، بلغتك الحالية.",
        )}
      </p>
      <div className="st-save-grid">
        <Picker
          label={text(ui, "Subject", "المادة")}
          value={si}
          options={board.subjects.map((row, index) => ({ id: String(index), name: row.name }))}
          newLabel={text(ui, "New subject", "مادة جديدة")}
          placeholder={text(ui, "e.g. Vocabulary", "مثلاً: Vocabulary")}
          onChoose={(value) => {
            setSi(value);
            setSj("");
          }}
          onCreate={(name) => {
            setSi(String(board.ensureDestination(name).si));
            setSj("");
          }}
        />
        <Picker
          label={text(ui, "Sub-subject", "المادة الفرعية")}
          value={sj}
          options={(subject?.subs ?? []).map((row, index) => ({
            id: String(index),
            name: row.name,
          }))}
          disabled={!subject}
          newLabel={text(ui, "New sub-subject", "فرعية جديدة")}
          placeholder={text(ui, "e.g. Animals", "مثلاً: Animals")}
          onChoose={setSj}
          onCreate={(name) => {
            if (!subject) return;
            setSj(String(board.ensureDestination(subject.name, name).sj));
          }}
        />
      </div>
      {subject && !sub && <DefaultNote ui={ui} />}
      <Actions
        ui={ui}
        kind="cards"
        count={chosen.size}
        busy={busy}
        ready={Boolean(subject)}
        error={error}
        onCancel={onCancel}
        onSave={save}
      />
    </div>
  );
}
