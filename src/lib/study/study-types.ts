// Shapes shared by the study page and its server functions (no server code here).
import type { CourseLanguage } from "@/lib/course-language";
import type { GuideContent } from "@/lib/guides/guide-content";

export type StudyLessonData = {
  lesson: {
    id: string;
    title: string;
    title_ar: string;
    topic: string;
    /** The language the lesson teaches ("de", "en", "fr"…). */
    taught: string;
    /** Set on a French, Spanish, Armenian, Japanese or Korean lesson, so Uzywa's written help knows which language it is about. */
    language?: CourseLanguage;
    objectives: { id: string; text: string; text_ar: string }[];
  };
  guide: {
    id: string;
    version: number;
    title: string;
    content: GuideContent;
    /** The same page in English, for learners who learn through English; null when it has none. */
    content_en?: GuideContent | null;
    learner_path: string;
    allow_download: boolean;
  };
  preview: boolean;
};

/** Marks the one hidden practice lesson an admin opens from "try the study page". */
export const SAMPLE_STUDY_TOPIC = "study-page-sample";
