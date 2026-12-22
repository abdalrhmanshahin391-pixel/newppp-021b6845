/**
 * One-off sample content so a brand-new student sees a working example in
 * every local study mode before creating anything. Runs once per browser,
 * never overwrites data the student already has, and everything it writes can
 * be deleted from the normal UI.
 *
 * The sample is language practice that matches the active learning language (German or
 * English, like the site's lessons). An earlier version shipped a medical (cardiology) sample;
 * `replaceOldSample` swaps that one out where the student never touched it.
 */

import { topicKey, type FlashCardItem } from "@/lib/use-flashcards";
import { questionKey, type StudyQuestion } from "@/lib/use-study-questions";
import { memoryKey, type MemoryPair } from "@/lib/use-memory-pairs";
import { FLASHCARD_SUBJECTS_KEY, QUESTION_SUBJECTS_KEY } from "@/lib/use-study-subjects";
import { getActiveLanguage, isSampleLanguage, langKey } from "@/lib/language-scope";

export const DEMO_FLAG = "rita_demo_seeded_v2";
export const MEMORY_SUBJECTS_KEY = "rita_memory_subjects";
const TODO_TASKS_KEY = "rita_todo_tasks";

const id = (n: number) => `demo-${n}-${Math.random().toString(36).slice(2, 7)}`;

type QuestionSeed = {
  stem: string;
  /** Exactly one option has an empty reason: that is the correct one. */
  options: [string, string][];
  explanation: string;
};

export type LanguageSample = {
  subject: string;
  subA: string;
  subB: string;
  cardsA: [string, string][];
  cardsB: [string, string][];
  questions: QuestionSeed[];
  pairs: [string, string][];
  todo: string;
};

/* ----------------------------------------------------------------- German */

const GERMAN: LanguageSample = {
  subject: "Sample subject — German A1",
  subA: "Sample · Greetings",
  subB: "Sample · At the café",
  cardsA: [
    ["Guten Morgen!", "صباح الخير!\nGood morning!"],
    ["Wie geht es dir?", "كيف حالك؟\nHow are you?"],
    ["Ich heiße Lina.", "اسمي لينا.\nMy name is Lina."],
    ["Woher kommst du?", "من أين أنت؟\nWhere are you from?"],
    ["Ich komme aus Jordanien.", "أنا من الأردن.\nI come from Jordan."],
    ["Tschüss!", "مع السلامة!\nBye!"],
  ],
  cardsB: [
    ["der Kaffee", "القهوة\ncoffee"],
    ["das Wasser", "الماء\nwater"],
    ["Ich möchte einen Tee, bitte.", "أريد شايًا، من فضلك.\nI'd like a tea, please."],
    ["Die Rechnung, bitte.", "الحساب، من فضلك.\nThe bill, please."],
  ],
  questions: [
    {
      stem: "Wie sagt man „صباح الخير“ auf Deutsch?",
      options: [
        ["Guten Abend", "Guten Abend تعني مساء الخير، وتقال في المساء."],
        ["Guten Morgen", ""],
        ["Gute Nacht", "Gute Nacht تعني تصبح على خير، وتقال قبل النوم."],
        ["Tschüss", "Tschüss تعني مع السلامة، وتقال عند الوداع."],
      ],
      explanation:
        "Concept — Morgen يعني الصباح، فـ Guten Morgen هي تحية الصباح.\n\nWhy this answer is right — نقول Guten Morgen حتى الظهر تقريبًا.\n\nWhy the others are wrong — Guten Abend للمساء، Gute Nacht قبل النوم، و Tschüss للوداع.\n\nSummary — Guten Morgen = صباح الخير.",
    },
    {
      stem: "Ich ___ Lina.",
      options: [
        ["heiße", ""],
        ["heißt", "heißt تأتي مع du (du heißt) أو er/sie (er heißt)، وليس مع ich."],
        ["heißen", "heißen تأتي مع wir و Sie و sie (الجمع)."],
        ["heiß", "heiß صفة تعني حار، وليست فعلًا."],
      ],
      explanation:
        "Concept — الفعل heißen (اسمه) يتغير حسب الفاعل.\n\nWhy this answer is right — مع ich تنتهي الأفعال غالبًا بـ -e: ich heiße.\n\nWhy the others are wrong — heißt لـ du و er/sie، heißen لـ wir و Sie، و heiß صفة.\n\nSummary — ich heiße، du heißt، er heißt.",
    },
    {
      stem: "Was bedeutet „die Rechnung“?",
      options: [
        ["القائمة", "القائمة (المنيو) بالألمانية die Speisekarte."],
        ["الحساب (الفاتورة)", ""],
        ["الطاولة", "الطاولة بالألمانية der Tisch."],
        ["النادل", "النادل بالألمانية der Kellner."],
      ],
      explanation:
        "Concept — في المقهى تطلب الحساب بجملة: Die Rechnung, bitte.\n\nWhy this answer is right — die Rechnung تعني الفاتورة أو الحساب.\n\nWhy the others are wrong — die Speisekarte القائمة، der Tisch الطاولة، der Kellner النادل.\n\nSummary — die Rechnung = الحساب.",
    },
    {
      stem: "Welcher Artikel passt? ___ Wasser",
      options: [
        ["der", "der للمذكر، مثل der Kaffee."],
        ["die", "die للمؤنث وللجمع، مثل die Rechnung."],
        ["das", ""],
        ["den", "den هي صيغة der في حالة المفعول به، وليست أداة Wasser."],
      ],
      explanation:
        "Concept — كل اسم ألماني له أداة: der أو die أو das، ونحفظها مع الكلمة.\n\nWhy this answer is right — Wasser اسم محايد: das Wasser.\n\nWhy the others are wrong — der Kaffee مذكر، die Rechnung مؤنث، و den صيغة أخرى لـ der.\n\nSummary — احفظ الاسم مع أداته: das Wasser.",
    },
    {
      stem: "„Woher kommst du?“ — Was ist die beste Antwort?",
      options: [
        ["Ich komme aus Jordanien.", ""],
        ["Ich heiße Lina.", "هذه تجيب عن سؤال الاسم: Wie heißt du?"],
        ["Mir geht es gut.", "هذه تجيب عن سؤال الحال: Wie geht es dir?"],
        ["Einen Kaffee, bitte.", "هذه طلب في المقهى، وليست جوابًا عن البلد."],
      ],
      explanation:
        "Concept — Woher يعني من أين، فالسؤال عن البلد.\n\nWhy this answer is right — نجيب بـ Ich komme aus + اسم البلد.\n\nWhy the others are wrong — الأجوبة الأخرى عن الاسم والحال وطلب في المقهى.\n\nSummary — Woher kommst du? → Ich komme aus Jordanien.",
    },
  ],
  pairs: [
    ["Guten Morgen", "صباح الخير"],
    ["Tschüss", "مع السلامة"],
    ["der Kaffee", "القهوة"],
    ["das Wasser", "الماء"],
    ["die Rechnung", "الحساب"],
    ["bitte", "من فضلك"],
  ],
  todo: "Sample: review the German sample cards",
};

/* ---------------------------------------------------------------- English */

const ENGLISH: LanguageSample = {
  subject: "Sample subject — English A1",
  subA: "Sample · am / is / are",
  subB: "Sample · Everyday words",
  cardsA: [
    ["I am a student.", "أنا طالب."],
    ["She is a teacher.", "هي معلمة."],
    ["They are my friends.", "هم أصدقائي."],
    ["The door is open.", "الباب مفتوح."],
    ["We are at home.", "نحن في البيت."],
    ["Are you tired?", "هل أنت متعب؟"],
  ],
  cardsB: [
    ["kitchen", "مطبخ"],
    ["breakfast", "فطور"],
    ["expensive", "غالي"],
    ["tomorrow", "غدًا"],
  ],
  questions: [
    {
      stem: "She ___ a teacher.",
      options: [
        ["am", "am تأتي مع I فقط."],
        ["is", ""],
        ["are", "are تأتي مع you و we و they."],
        ["be", "be هو الفعل في صيغته الأصلية، ولا يأتي هنا بعد She."],
      ],
      explanation:
        "Concept — الفعل to be يتغير حسب الفاعل: I am، he/she/it is، you/we/they are.\n\nWhy this answer is right — She مفردة، فنقول She is.\n\nWhy the others are wrong — am مع I، و are مع الجمع و you، و be صيغة أصلية.\n\nSummary — he / she / it → is.",
    },
    {
      stem: "I ___ tired today.",
      options: [
        ["am", ""],
        ["is", "is تأتي مع he و she و it."],
        ["are", "are تأتي مع you و we و they."],
        ["be", "be لا يأتي بعد I في جملة كهذه."],
      ],
      explanation:
        "Concept — مع I نستخدم am دائمًا.\n\nWhy this answer is right — I am tired = أنا متعب.\n\nWhy the others are wrong — is للمفرد الغائب، و are للجمع و you.\n\nSummary — I → am.",
    },
    {
      stem: "They ___ my friends.",
      options: [
        ["am", "am تأتي مع I فقط."],
        ["is", "is تأتي مع المفرد: he و she و it."],
        ["are", ""],
        ["be", "be صيغة أصلية ولا تأتي هنا."],
      ],
      explanation:
        "Concept — They تعني أكثر من شخص، والجمع يأخذ are.\n\nWhy this answer is right — They are my friends = هم أصدقائي.\n\nWhy the others are wrong — am مع I، و is مع المفرد.\n\nSummary — you / we / they → are.",
    },
    {
      stem: "What does “kitchen” mean?",
      options: [
        ["غرفة النوم", "غرفة النوم بالإنجليزية bedroom."],
        ["مطبخ", ""],
        ["حمام", "الحمام بالإنجليزية bathroom."],
        ["صالة", "الصالة بالإنجليزية living room."],
      ],
      explanation:
        "Concept — كلمات البيت من أول الكلمات التي نتعلمها.\n\nWhy this answer is right — kitchen تعني المطبخ.\n\nWhy the others are wrong — bedroom غرفة النوم، bathroom الحمام، living room الصالة.\n\nSummary — kitchen = مطبخ.",
    },
    {
      stem: "Choose the correct question.",
      options: [
        ["Are you tired?", ""],
        ["Is you tired?", "you تأخذ are وليس is."],
        ["Do you tired?", "tired صفة، فنستخدم الفعل to be وليس do."],
        ["You tired are?", "ترتيب الكلمات خطأ: في السؤال يأتي are أولًا."],
      ],
      explanation:
        "Concept — لنسأل بالفعل to be ننقله إلى أول الجملة: You are tired → Are you tired?\n\nWhy this answer is right — Are you tired? فيها الفعل الصحيح والترتيب الصحيح.\n\nWhy the others are wrong — is لا تأتي مع you، و do لا يأتي مع صفة، والترتيب الأخير خطأ.\n\nSummary — السؤال: Are + you + الصفة؟",
    },
  ],
  pairs: [
    ["kitchen", "مطبخ"],
    ["breakfast", "فطور"],
    ["expensive", "غالي"],
    ["tomorrow", "غدًا"],
    ["I", "am"],
    ["they", "are"],
  ],
  todo: "Sample: review the English sample cards",
};

const SAMPLES: Record<string, LanguageSample> = { de: GERMAN, en: ENGLISH };

/**
 * The sample for the active learning language: German for German, English for English or when
 * no language is chosen yet. Other languages get no sample, so nobody sees cards in the wrong language.
 */
export function currentSample(): LanguageSample | null {
  const language = getActiveLanguage();
  if (language === null) return ENGLISH;
  return SAMPLES[language] ?? null;
}

/** The sample's board (one subject, two subtopics), or an empty board when there is no sample. */
export function sampleBoard(sample: LanguageSample | null = currentSample()) {
  if (!sample) return [];
  return [{ name: sample.subject, subs: [{ name: sample.subA }, { name: sample.subB }] }];
}

function toCards(pairs: [string, string][]): FlashCardItem[] {
  return pairs.map(([front, back], i) => ({
    id: id(i),
    front,
    back,
    frontStyle: { size: "m", bold: true, align: "center" },
    backStyle: { size: "m", align: "center" },
  }));
}

function toQuestions(seeds: QuestionSeed[]): StudyQuestion[] {
  return seeds.map((q, i) => ({
    id: id(101 + i),
    stem: q.stem,
    options: q.options.map(([body, reason], j) => ({
      letter: "ABCD"[j],
      body,
      is_correct: reason === "",
      wrong_reason: reason,
    })),
    correct_explanation: q.explanation,
    reference_note: "Sample question — delete it any time.",
  }));
}

function toPairs(pairs: [string, string][]): MemoryPair[] {
  return pairs.map(([left, right], i) => ({ id: id(200 + i), left, right, misses: 0 }));
}

/** Sample cards for the active language, as the shared sample deck shows them. */
export function sampleCards(sample: LanguageSample | null = currentSample()) {
  if (!sample) return null;
  return {
    subA: sample.subA,
    subB: sample.subB,
    cardsA: toCards(sample.cardsA),
    cardsB: toCards(sample.cardsB),
  };
}

/* ------------------------------------------------------------------- todo */

const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return z.toISOString().slice(0, 10);
};

/* ------------------------------------------------------------------- seed */

function empty(key: string) {
  const raw = window.localStorage.getItem(key);
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length === 0 : !parsed;
  } catch {
    return true;
  }
}

function put(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------- old medical sample (before Dec 2026) */

const OLD_SUBJECT = "Sample subject — Cardiology";
const OLD_SUB_A = "Sample · Myocardial infarction";
const OLD_SUB_B = "Sample · Heart failure";
const OLD_TODO = "Sample: read the cardiology sample cards";
/** Fronts of the old sample cards, so only an untouched copy is replaced. */
const OLD_FRONTS_A = [
  "Most common cause of myocardial infarction?",
  "First ECG change in a STEMI?",
  "Most specific cardiac biomarker?",
  "When does troponin rise after infarction?",
  "Artery behind an inferior STEMI (II, III, aVF)?",
  "First drug given in suspected acute coronary syndrome?",
];
const OLD_FRONTS_B = [
  "Definition of heart failure with reduced ejection fraction?",
  "Best blood test to rule out heart failure?",
  "Classic chest X-ray signs of pulmonary oedema?",
  "Four drug classes that improve survival in HFrEF?",
];

/** True when `boardKey` holds only the old sample subject, with its two subtopics unchanged. */
function isOldBoard(boardKey: string) {
  const board = read(boardKey);
  if (!Array.isArray(board) || board.length !== 1) return false;
  const [subject] = board as { name?: string; subs?: { name?: string }[] }[];
  const subs = (subject?.subs ?? []).map((s) => s?.name);
  return (
    subject?.name === OLD_SUBJECT &&
    subs.length === 2 &&
    subs[0] === OLD_SUB_A &&
    subs[1] === OLD_SUB_B
  );
}

/**
 * True when the list at `key` is missing or is still the old sample: the same card fronts when
 * `fronts` is given, otherwise only items with the `demo-` ids the seed wrote.
 */
function untouched(key: string, fronts: string[] | null) {
  const list = read(key);
  if (list === null) return true;
  if (!Array.isArray(list)) return false;
  const items = list as { id?: unknown; front?: unknown }[];
  if (fronts)
    return items.length === fronts.length && items.every((c, i) => c?.front === fronts[i]);
  return items.every((item) => typeof item?.id === "string" && item.id.startsWith("demo-"));
}

/**
 * Swaps the old cardiology sample for the language sample in the active language's space,
 * but only where the student left it exactly as it was seeded. Anything they edited stays.
 */
function replaceOldSample(sample: LanguageSample | null) {
  const flashBoard = langKey(FLASHCARD_SUBJECTS_KEY);
  if (
    isOldBoard(flashBoard) &&
    untouched(topicKey(OLD_SUBJECT, OLD_SUB_A), OLD_FRONTS_A) &&
    untouched(topicKey(OLD_SUBJECT, OLD_SUB_B), OLD_FRONTS_B)
  ) {
    window.localStorage.removeItem(topicKey(OLD_SUBJECT, OLD_SUB_A));
    window.localStorage.removeItem(topicKey(OLD_SUBJECT, OLD_SUB_B));
    if (sample) {
      put(topicKey(sample.subject, sample.subA), toCards(sample.cardsA));
      put(topicKey(sample.subject, sample.subB), toCards(sample.cardsB));
    }
    put(flashBoard, sampleBoard(sample));
  }

  const questionBoard = langKey(QUESTION_SUBJECTS_KEY);
  if (
    isOldBoard(questionBoard) &&
    untouched(questionKey(OLD_SUBJECT, OLD_SUB_A), null) &&
    untouched(questionKey(OLD_SUBJECT, OLD_SUB_B), null)
  ) {
    window.localStorage.removeItem(questionKey(OLD_SUBJECT, OLD_SUB_A));
    window.localStorage.removeItem(questionKey(OLD_SUBJECT, OLD_SUB_B));
    if (sample) put(questionKey(sample.subject, sample.subA), toQuestions(sample.questions));
    put(questionBoard, sampleBoard(sample));
  }

  const memoryBoard = langKey(MEMORY_SUBJECTS_KEY);
  if (
    isOldBoard(memoryBoard) &&
    untouched(memoryKey(OLD_SUBJECT, OLD_SUB_A), null) &&
    untouched(memoryKey(OLD_SUBJECT, OLD_SUB_B), null)
  ) {
    window.localStorage.removeItem(memoryKey(OLD_SUBJECT, OLD_SUB_A));
    window.localStorage.removeItem(memoryKey(OLD_SUBJECT, OLD_SUB_B));
    if (sample) put(memoryKey(sample.subject, sample.subA), toPairs(sample.pairs));
    put(memoryBoard, sampleBoard(sample));
  }

  const todos = read(TODO_TASKS_KEY);
  if (Array.isArray(todos) && todos.some((t) => t?.title === OLD_TODO)) {
    const title = sample ? sample.todo : "Sample: set up my own subject";
    put(
      TODO_TASKS_KEY,
      todos.map((t) => (t?.title === OLD_TODO ? { ...t, title } : t)),
    );
  }
}

/**
 * Replaces an untouched copy of the old medical sample in the active language's space. Boards call
 * it before they read, so a page never shows (or saves back) the old sample before startup runs.
 */
export function replaceOldSampleBoards() {
  if (typeof window === "undefined" || !isSampleLanguage()) return;
  try {
    replaceOldSample(currentSample());
  } catch {
    /* ignore */
  }
}

/** Ensures the sample flashcards and subject exist in localStorage if the user has 0 subjects. */
export function ensureSampleFlashcards() {
  if (typeof window === "undefined") return;
  // The sample belongs to the learner's first language only; a language added later starts empty.
  if (!isSampleLanguage()) return;
  const sample = currentSample();
  try {
    replaceOldSample(sample);
    if (!sample) return;

    const raw = window.localStorage.getItem(langKey(FLASHCARD_SUBJECTS_KEY));
    let hasValidSubjects = false;
    if (raw) {
      const parsed = JSON.parse(raw);
      hasValidSubjects = Array.isArray(parsed) && parsed.length > 0;
    }

    if (!hasValidSubjects) {
      put(langKey(FLASHCARD_SUBJECTS_KEY), sampleBoard(sample));
      put(topicKey(sample.subject, sample.subA), toCards(sample.cardsA));
      put(topicKey(sample.subject, sample.subB), toCards(sample.cardsB));
    }
  } catch {
    /* ignore */
  }
}

/** Seeds the sample content once. Safe to call on every page load. */
export function seedDemoContent() {
  if (typeof window === "undefined") return;
  try {
    // Always guarantee sample flashcards if the board is empty (and replace the old medical sample)
    ensureSampleFlashcards();

    if (window.localStorage.getItem(DEMO_FLAG)) return;
    window.localStorage.setItem(DEMO_FLAG, new Date().toISOString());

    const sample = isSampleLanguage() ? currentSample() : null;

    if (sample && empty(langKey(QUESTION_SUBJECTS_KEY))) {
      put(langKey(QUESTION_SUBJECTS_KEY), sampleBoard(sample));
      put(questionKey(sample.subject, sample.subA), toQuestions(sample.questions));
    }

    if (sample && empty(langKey(MEMORY_SUBJECTS_KEY))) {
      put(langKey(MEMORY_SUBJECTS_KEY), sampleBoard(sample));
      put(memoryKey(sample.subject, sample.subA), toPairs(sample.pairs));
    }

    if (empty(TODO_TASKS_KEY)) {
      put(TODO_TASKS_KEY, [
        ...(sample
          ? [
              {
                id: id(301),
                title: sample.todo,
                due: isoDay(0),
                priority: "important",
                stage: "todo",
                order: 0,
              },
              {
                id: id(302),
                title: "Sample: run a 5-question sample round",
                due: isoDay(2),
                priority: "low",
                stage: "todo",
                order: 1,
              },
            ]
          : []),
        {
          id: id(303),
          title: "Sample: set up my own subject",
          done: true,
          completedAt: new Date().toISOString(),
          priority: "none",
          stage: "done",
          order: 2,
        },
      ]);
    }
  } catch {
    /* storage blocked — nothing to seed */
  }
}
