/** Each tool that asks Emith, as an admin reads it (the usage page and the test in the top bar). */
export const EMITH_TOOL_NAMES: Record<string, { ar: string; en: string }> = {
  page_translate: { ar: "ترجم الصفحة", en: "Translate the page" },
  page_explain: { ar: "فهّمني الصفحة", en: "Explain the page" },
  book_text: { ar: "مساعد الكتاب (تحديد)", en: "Book helper (selection)" },
  book_cards: { ar: "بطاقات من كتاب", en: "Cards from a book" },
  book_mcq: { ar: "أسئلة من كتاب", en: "Questions from a book" },
  study_text: { ar: "شرح بالدرس", en: "Explanation in a lesson" },
  study_reply: { ar: "شرح جواب يوزيوا", en: "Explaining a reply" },
  study_ask: { ar: "سؤال بالدرس", en: "Question in a lesson" },
  cards: { ar: "بطاقات بالدرس", en: "Lesson cards" },
  mcq: { ar: "أسئلة بالدرس", en: "Lesson questions" },
  coach: { ar: "تصحيح الجملة", en: "Sentence check" },
  word_game: { ar: "لعبة الكلمات", en: "Word game" },
  whiteboard: { ar: "اللوح بالدرس", en: "Lesson whiteboard" },
  talk_board: {
    ar: "شرح وبطاقات وأسئلة من المحادثة",
    en: "Explanations, cards and questions in a conversation",
  },
  call_board: { ar: "لوح بالمكالمة", en: "Board in a call" },
  phrase: { ar: "معنى كلمة (بدون خطة)", en: "Meaning of a word (no plan)" },
  speech_check: { ar: "سماع جملة مسجّلة (بدون خطة)", en: "A recorded sentence (no plan)" },
  lecture: { ar: "أسئلة محاضرة (بدون خطة)", en: "Lecture questions (no plan)" },
  card_import: { ar: "بطاقات من ملف (بدون خطة)", en: "Cards from a file (no plan)" },
};

export function emithToolName(tool: string, lang: "ar" | "en" = "ar"): string {
  return EMITH_TOOL_NAMES[tool]?.[lang] ?? tool;
}
