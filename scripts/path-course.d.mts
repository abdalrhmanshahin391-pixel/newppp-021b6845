export type CourseWord = {
  word: string;
  article: string | null;
  meaning: string;
  meaning_en: string;
  example: string;
  example_ar: string;
  example_en: string;
  emoji: string;
};
export type CourseSentence = { text: string; meaning: string; meaning_en: string; focus: string };
export type CourseQuestion = {
  stem: string;
  options: { body: string; is_correct: boolean }[];
  explanation: string;
};
export type CourseStop = {
  type: string;
  title: string;
  words?: CourseWord[];
  sentences?: CourseSentence[];
  questions?: CourseQuestion[];
};
export type CourseLevels = Record<
  string,
  { units: [number, number]; migration: string; drizzle: string }
>;
export type PathCourse = {
  SOURCE: string;
  LEVELS: CourseLevels;
  TITLES_FILE: string;
  buildLevel(level: string): {
    lessons: {
      seq: number;
      lesson: { title: string; title_ar: string; topic: string };
      content: unknown;
    }[];
    layout: CourseStop[];
    guides: { code: string; title: string; content: { en: unknown } }[];
    titles: Record<string, string>;
  };
  buildSql(level: string): string;
  sqlFiles(level: string): string[];
  titlesFile(): string;
};
