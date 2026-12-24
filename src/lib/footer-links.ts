export type FooterColumn = { heading: string; links: { label: string; to: string }[] };

/**
 * The footer's columns: the language-learning places a visitor (or a payment provider's reviewer)
 * should see. The older study tools (Lecture Lab, to-do, exam schedule, classrooms) stay in the app
 * for signed-in learners but are not advertised here.
 */
export function footerColumns(ar: boolean, offersEnabled: boolean): FooterColumn[] {
  return [
    {
      heading: ar ? "يوزيوا" : "Uzywa",
      links: [
        { label: ar ? "محادثة حرة" : "Free conversation", to: "/rita-conversations" },
        { label: ar ? "محادثة حيّة" : "Live conversation", to: "/rita-live" },
        { label: ar ? "دروس يوزيوا" : "Uzywa's lessons", to: "/rita-lessons" },
        { label: ar ? "من نحن" : "About us", to: "/about" },
      ],
    },
    {
      heading: ar ? "اقرأ والعب" : "Read and play",
      links: [
        { label: ar ? "المكتبة" : "Library", to: "/books" },
        { label: ar ? "دفتري" : "Notebook", to: "/books/notebook" },
        { label: ar ? "الألعاب" : "Games", to: "/games" },
      ],
    },
    {
      heading: ar ? "البطاقات" : "Flashcards",
      links: [
        { label: ar ? "بطاقاتي" : "My flashcards", to: "/study" },
        { label: ar ? "شادوينق" : "Shadowing", to: "/shadowing" },
        { label: ar ? "بطاقات مشتركة" : "Shared flashcards", to: "/share" },
        { label: ar ? "شارك مجموعة" : "Share a deck", to: "/share/new" },
      ],
    },
    {
      heading: ar ? "الحساب" : "Account",
      links: [
        { label: ar ? "الخطط والأسعار" : "Plans & pricing", to: "/pricing" },
        ...(offersEnabled ? [{ label: ar ? "عروض خاصة" : "Special offers", to: "/offers" }] : []),
      ],
    },
  ];
}
