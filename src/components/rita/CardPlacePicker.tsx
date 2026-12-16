// Where a free conversation's cards go (Dec 2026): a subject and a sub-subject on the flashcards
// board of the language being learned. Before a new conversation it is chosen above the start
// circle (the circle waits for it); the sentence panel shows the same picker for an older
// conversation that has none. A new subject or sub-subject is made on the board at once.
import { useMemo, useState } from "react";
import { FolderOpen } from "lucide-react";
import { Picker } from "@/components/rita-study/SavePicker";
import { useStudySubjects } from "@/lib/use-study-subjects";
import type { CardPlace } from "@/lib/free-talk-cards";
import "@/components/rita-study/study-practice.css";
import "./card-place.css";
import { learnerText as lt } from "@/lib/learner-language";

export function CardPlacePicker({
  value,
  onChange,
  title = lt("وين بدك تنحفظ جمل هالمحادثة؟", "Where should this talk's sentences be saved?"),
  hint = lt(
    "من مواضيع الفلاش كاردز تبعتك. البطاقات اللي بتحفظها من جملك بتروح هون.",
    "From your flashcard subjects. Cards you save from your sentences go here.",
  ),
  dark = false,
  chosenLabel = lt("الجمل بتنحفظ في", "Sentences are saved in"),
}: {
  value: CardPlace | null;
  onChange: (place: CardPlace) => void;
  /** Empty: no heading (the call window has its own). */
  title?: string;
  hint?: string;
  /** White on the call window's black. */
  dark?: boolean;
  /** The words before the chosen place ("the sentences go to"). */
  chosenLabel?: string;
}) {
  const board = useStudySubjects();
  const [editing, setEditing] = useState(!value);
  const [subject, setSubject] = useState(value?.subject ?? "");
  const [sub, setSub] = useState(value?.sub ?? "");

  const subjects = useMemo(
    () => board.subjects.map((row) => ({ id: row.name, name: row.name })),
    [board.subjects],
  );
  const subs = useMemo(
    () =>
      (board.subjects.find((row) => row.name === subject)?.subs ?? []).map((row) => ({
        id: row.name,
        name: row.name,
      })),
    [board.subjects, subject],
  );

  const choose = (nextSubject: string, nextSub: string) => {
    setSubject(nextSubject);
    setSub(nextSub);
    if (nextSubject && nextSub) {
      onChange({ subject: nextSubject, sub: nextSub });
      setEditing(false);
    }
  };

  if (value && !editing) {
    return (
      <div className="ft-place is-chosen" dir={lt("rtl", "ltr")}>
        <FolderOpen size={15} aria-hidden="true" />
        <span className="ft-place-where">
          {chosenLabel}{" "}
          <b dir="auto">
            {value.subject} / {value.sub}
          </b>
        </span>
        <button
          type="button"
          className="ft-place-change"
          onClick={() => {
            setSubject(value.subject);
            setSub(value.sub);
            setEditing(true);
          }}
        >
          {lt("غيّر", "Change")}
        </button>
      </div>
    );
  }

  return (
    <section
      className={dark ? "ft-place is-dark" : "ft-place"}
      dir={lt("rtl", "ltr")}
      aria-label={title || lt("مكان حفظ الجمل", "Where sentences are saved")}
    >
      {title && <p className="ft-place-title">{title}</p>}
      {hint && <p className="ft-place-hint">{hint}</p>}
      <div className="ft-place-grid">
        <Picker
          label={lt("الموضوع", "Subject")}
          value={subject}
          options={subjects}
          newLabel={lt("جديد", "New")}
          placeholder={lt("اسم الموضوع", "Subject name")}
          onChoose={(id) => choose(id, "")}
          onCreate={(name) => {
            board.ensureDestination(name);
            choose(name, "");
          }}
        />
        <Picker
          label={lt("الموضوع الفرعي", "Sub-subject")}
          value={sub}
          options={subs}
          disabled={!subject}
          newLabel={lt("جديد", "New")}
          placeholder={lt("اسم الموضوع الفرعي", "Sub-subject name")}
          onChoose={(id) => choose(subject, id)}
          onCreate={(name) => {
            board.ensureDestination(subject, name);
            choose(subject, name);
          }}
        />
      </div>
      {value && (
        <button type="button" className="ft-place-change" onClick={() => setEditing(false)}>
          {lt("خلّيه", "Keep")} {value.subject} / {value.sub}
        </button>
      )}
    </section>
  );
}
