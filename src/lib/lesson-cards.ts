// Saving a whole lesson's words (and its own sentences) as flashcards after its exercises
// (Dec 2026). The learner picks a subject and a sub-subject of their own board; the subject they
// picked last time is suggested again, with the lesson's title as the sub-subject, so each lesson
// lands in its own sub-subject under one subject. Cards already in that sub-subject are not added
// twice, and a save counts only once the cards read back from storage.
import { spokenWord, type PoolSentence, type StopWord } from "./path-words.ts";
import { CARD_LIMIT, readCards, writeCards, type FlashCardItem } from "./use-flashcards.ts";
import { newCards, same } from "./study/practice-save.ts";
import { langKey } from "./language-scope.ts";
import { uiText } from "./ui-language.ts";

export type LessonCardFace = { front: string; back: string };
/** What a card holds, so the save list can group it: a word, a sentence or a question. */
export type LessonCardKind = "word" | "sentence" | "question";
export type LessonCard = LessonCardFace & { kind: LessonCardKind };
export type LessonCardPlace = { subject: string; sub: string };

/** The subject suggested the first time (the one the words page always used), in Arabic. */
export const DEFAULT_LESSON_SUBJECT = "كلمات الدروس";
/** The same first suggestion on an English site. */
export const DEFAULT_LESSON_SUBJECT_EN = "Lesson words";

/**
 * The first suggestion in the site's language. It is only a suggestion: once a learner saves, the
 * subject they chose (either name) is remembered and suggested again, so earlier saves stay put.
 */
export function defaultLessonSubject(): string {
  return uiText(DEFAULT_LESSON_SUBJECT_EN, DEFAULT_LESSON_SUBJECT);
}
/** The learner's last chosen subject, per language (a `rita_` key, so it follows their account). */
const PLACE_KEY = "rita_lesson_cards_subject";

/** Every word of the lesson, then the lesson's own sentences: one card each, in lesson order. */
export function lessonCardFaces(words: StopWord[], pool: PoolSentence[]): LessonCard[] {
  const faces: LessonCard[] = words.map((word) => ({
    kind: "word" as const,
    front: spokenWord(word),
    back: [
      `${word.emoji ? `${word.emoji} ` : ""}${word.meaning}`,
      word.plural ? `${uiText("Plural", "الجمع")}: die ${word.plural}` : "",
      word.example ? `\n${word.example}` : "",
      word.example_ar,
    ]
      .filter(Boolean)
      .join("\n"),
  }));
  for (const sentence of pool)
    if (sentence.sentence !== undefined)
      faces.push({ kind: "sentence", front: sentence.text, back: sentence.meaning });
  return faces.filter((face) => face.front.trim() && face.back.trim());
}

const tidy = (text: string | null | undefined) => (text ?? "").replace(/[ \t]+/g, " ").trim();
const joined = (...parts: (string | null | undefined)[]) =>
  parts.map(tidy).filter(Boolean).join("\n");

/** Cards in lesson order, with blank faces and repeated fronts (case and spacing aside) left out. */
export function uniqueCards(cards: LessonCard[]): LessonCard[] {
  const seen = new Set<string>();
  const out: LessonCard[] = [];
  for (const card of cards) {
    const front = tidy(card.front);
    const back = card.back.trim();
    const key = same(front);
    if (!key || !back || seen.has(key)) continue;
    seen.add(key);
    out.push({ kind: card.kind, front, back });
  }
  return out;
}

/** A questions stop: each answered question, with its right answer (and why) on the back. */
export function quizCards(
  questions: { stem: string; options: string[] }[],
  marks: { answer: number; explanation: string | null }[],
): LessonCard[] {
  return uniqueCards(
    marks.flatMap((mark, i) => {
      const question = questions[i];
      const right = question?.options[mark.answer];
      if (!question || !right) return [];
      return [
        { kind: "question" as const, front: question.stem, back: joined(right, mark.explanation) },
      ];
    }),
  );
}

/** A films stop: every clip's target word, then every clip's sentence with its meaning. */
export function clipCards(
  clips: { en: string; ar: string; target: string; target_ar: string; context_ar?: string }[],
): LessonCard[] {
  return uniqueCards([
    ...clips.map((clip) => ({
      kind: "word" as const,
      front: clip.target,
      back: joined(clip.target_ar, clip.en),
    })),
    ...clips.map((clip) => ({ kind: "sentence" as const, front: clip.en, back: clip.ar })),
  ]);
}

/** One part of a talk lesson as the learner saw it: its title, small table and examples. */
export type SeenLessonPart = {
  title: string;
  table: { left: string; right: string }[];
  examples: { text: string; note: string }[];
};

/**
 * A talk lesson: the examples of every part the learner went through (the note, or the part's
 * title when an example has none, on the back) and the rows of each part's table.
 */
export function talkLessonCards(parts: SeenLessonPart[]): LessonCard[] {
  return uniqueCards(
    parts.flatMap((part) => [
      ...part.examples.map((example) => ({
        kind: "sentence" as const,
        front: example.text,
        back: tidy(example.note) || tidy(part.title),
      })),
      ...part.table.map((row) => ({ kind: "word" as const, front: row.left, back: row.right })),
    ]),
  );
}

/** Repeat: each sentence of the round with its meaning. */
export function sentenceCards(sentences: { en: string; ar: string }[]): LessonCard[] {
  return uniqueCards(
    sentences.map((sentence) => ({
      kind: "sentence" as const,
      front: sentence.en,
      back: sentence.ar,
    })),
  );
}

/** The fronts (compared as `same` does) already saved in one sub-subject. */
export function savedFronts(place: LessonCardPlace): Set<string> {
  return new Set(readCards(place.subject, place.sub).map((card) => same(card.front)));
}

/** Where to suggest saving: the subject chosen last time (or the default) and the lesson's title. */
export function suggestedPlace(lastSubject: string | null, title: string): LessonCardPlace {
  return {
    subject: lastSubject?.trim() || defaultLessonSubject(),
    sub: (title.trim() || uiText("Words", "كلمات")).slice(0, 60),
  };
}

export type MergeResult = { cards: FlashCardItem[]; added: number; already: number; full: boolean };

/** The topic's cards with the lesson's new ones added after them (none twice, up to the limit). */
export function mergeLessonCards(
  existing: FlashCardItem[],
  faces: LessonCardFace[],
  makeId: () => string,
  limit = CARD_LIMIT,
): MergeResult {
  const { add, skipped } = newCards(existing, faces);
  const room = Math.max(0, limit - existing.length);
  const kept = add.slice(0, room);
  return {
    cards: [...existing, ...kept.map((face) => ({ id: makeId(), ...face }))],
    added: kept.length,
    already: skipped,
    full: kept.length < add.length,
  };
}

let counter = 0;
const freshId = () =>
  `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export type SaveResult = { ok: boolean; added: number; already: number; full: boolean };

/**
 * Writes the lesson's cards into one sub-subject (the place must already be on the board) and
 * checks they really are there by reading them back.
 */
export function saveLessonCards(place: LessonCardPlace, cards: LessonCardFace[]): SaveResult {
  // Only the two faces are stored: a card's kind is for the save list, not the board.
  const faces = cards.map(({ front, back }) => ({ front, back }));
  const existing = readCards(place.subject, place.sub);
  const merged = mergeLessonCards(existing, faces, freshId);
  const written = !merged.added || writeCards(place.subject, place.sub, merged.cards);
  const there = new Set(readCards(place.subject, place.sub).map((card) => same(card.front)));
  const ok =
    written && merged.cards.slice(existing.length).every((card) => there.has(same(card.front)));
  return { ok, added: merged.added, already: merged.already, full: merged.full };
}

export function lastLessonSubject(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(langKey(PLACE_KEY));
  } catch {
    return null;
  }
}

export function rememberLessonSubject(subject: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(langKey(PLACE_KEY), subject);
  } catch {
    /* private mode: the suggestion falls back to the default */
  }
}
