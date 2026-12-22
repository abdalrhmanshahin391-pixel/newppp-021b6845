// The words of Emith's tips (see emith-tips.ts for when they show). Loaded only with the tip card,
// so pages for people who never see it download none of this. TIP_COUNT in emith-tips.ts must
// match the length of this list (the test checks it).

export type TipLang = "en" | "ar";
export type TipPose = "stand" | "think" | "idea" | "teach" | "cheer" | "listen" | "laptop";
type Words = Record<TipLang, string>;
export type TipAction =
  | { kind: "link"; to: string; search?: Record<string, string>; label: Words }
  | { kind: "tour"; label: Words };
export type EmithTip = {
  id: string;
  topic: Words;
  text: Words;
  pose: TipPose;
  action?: TipAction;
};

export const EMITH_TIPS: EmithTip[] = [
  {
    id: "inbox",
    topic: { en: "What's new", ar: "شو الجديد" },
    text: {
      en: "Tap the envelope at the top now and then. New features on Uzywa arrive there first.",
      ar: "اضغط على الظرف اللي فوق كل فترة. المزايا الجديدة بيوزيوا بتوصل هناك أول.",
    },
    pose: "stand",
  },
  {
    id: "wheel",
    topic: { en: "Emith", ar: "إيمث" },
    text: {
      en: "Select any word or sentence and tap Emith's circle. She can explain it, make flashcards from it or give you practice.",
      ar: "حدّد أي كلمة أو جملة واضغط على دائرة إيمث. بتشرحلك إياها، أو بتعمل منها فلاش كاردز، أو بتعطيك تمرين عليها.",
    },
    pose: "idea",
  },
  {
    id: "password",
    topic: { en: "Your account", ar: "حسابك" },
    text: {
      en: "A longer password is a safer one. Make yours at least 12 characters, and don't use it on any other site.",
      ar: "كل ما كانت كلمة السر أطول، كل ما كانت أأمن. خلّيها 12 حرف على الأقل، وما تستعملها بأي موقع ثاني.",
    },
    pose: "think",
    action: {
      kind: "link",
      to: "/settings",
      search: { section: "security" },
      label: { en: "Change password", ar: "غيّر كلمة السر" },
    },
  },
  {
    id: "flashcards",
    topic: { en: "Review", ar: "مراجعة" },
    text: {
      en: "Collect flashcards as you learn, then review a few every day. A little often sticks better than a lot at once.",
      ar: "جمّع فلاش كاردز وإنت بتتعلّم، وراجع شوي منهم كل يوم. القليل الدايم بيثبت أكثر من الكثير مرة وحدة.",
    },
    pose: "teach",
    action: { kind: "link", to: "/study", label: { en: "My flashcards", ar: "بطاقاتي" } },
  },
  {
    id: "talk",
    topic: { en: "Speaking", ar: "المحادثة" },
    text: {
      en: "Speak out loud, even when it isn't perfect. Uzywa answers in a sentence or two, and you can tap any word in her reply.",
      ar: "احكي بصوت عالي حتى لو مش مزبوط تمام. يوزيوا بترد بجملة أو جملتين، وبتقدر تضغط على أي كلمة بردّها.",
    },
    pose: "listen",
    action: {
      kind: "link",
      to: "/rita-conversations",
      label: { en: "Start talking", ar: "ابدأ تحكي" },
    },
  },
  {
    id: "board",
    topic: { en: "Emith", ar: "إيمث" },
    text: {
      en: "Stuck on a rule? Choose «Explain» on Emith's wheel, and a board walks you through it step by step.",
      ar: "علقت بقاعدة؟ اختار «اشرحلي» من دولاب إيمث، وبينفتحلك لوح بيشرحها خطوة خطوة.",
    },
    pose: "teach",
  },
  {
    id: "library",
    topic: { en: "Library", ar: "المكتبة" },
    text: {
      en: "Every book in the library shows its level. A book just below your level makes for easy, happy reading.",
      ar: "كل كتاب بالمكتبة مكتوب عليه مستواه. كتاب أسهل من مستواك بشوي بيخلّي القراءة سهلة وممتعة.",
    },
    pose: "laptop",
    action: { kind: "link", to: "/books", label: { en: "Open the library", ar: "افتح المكتبة" } },
  },
  {
    id: "games",
    topic: { en: "Games", ar: "ألعاب" },
    text: {
      en: "Tired of studying? Five minutes of Wordcraft or Pairs is a break that still teaches you words.",
      ar: "تعبت من الدراسة؟ خمس دقايق Wordcraft أو Pairs استراحة وبتعلّمك كلمات كمان.",
    },
    pose: "cheer",
    action: { kind: "link", to: "/games", label: { en: "Play a game", ar: "العب لعبة" } },
  },
  {
    id: "lessons",
    topic: { en: "Lessons", ar: "الدروس" },
    text: {
      en: "Lessons pick up where you stopped. One lesson a day keeps your road moving.",
      ar: "الدروس بتكمل من وين ما وقفت. درس واحد كل يوم بيخلّي طريقك ماشي.",
    },
    pose: "stand",
  },
  {
    id: "exams",
    topic: { en: "Planning", ar: "التنظيم" },
    text: {
      en: "Put your exam dates in the exam schedule, and plan your week in the to-do list.",
      ar: "حط مواعيد امتحاناتك بجدول الامتحانات، ونظّم أسبوعك بقائمة المهام.",
    },
    pose: "think",
    action: {
      kind: "link",
      to: "/study/exams",
      label: { en: "Exam schedule", ar: "جدول الامتحانات" },
    },
  },
  {
    id: "signout",
    topic: { en: "Your account", ar: "حسابك" },
    text: {
      en: "On a shared or public computer, sign out when you finish, so nobody else opens your account.",
      ar: "إذا كنت على جهاز مشترك أو عام، اطلع من حسابك لما تخلّص، عشان ما حدا غيرك يفتحه.",
    },
    pose: "think",
  },
  {
    id: "groups",
    topic: { en: "Study together", ar: "ادرس مع غيرك" },
    text: {
      en: "Studying with friends? Make a group in Classrooms & groups and learn together.",
      ar: "بتدرس مع صحابك؟ اعمل مجموعة بالصفوف والمجموعات وتعلّموا مع بعض.",
    },
    pose: "cheer",
    action: { kind: "link", to: "/spaces", label: { en: "My groups", ar: "مجموعاتي" } },
  },
  {
    id: "shared",
    topic: { en: "Review", ar: "مراجعة" },
    text: {
      en: "Shared flashcards has decks other learners made. Have a look before you start one from nothing.",
      ar: "بالبطاقات المشتركة في مجموعات عملها متعلّمين غيرك. شوفها قبل ما تبدأ وحدة من الصفر.",
    },
    pose: "idea",
    action: { kind: "link", to: "/share", label: { en: "Shared decks", ar: "البطاقات المشتركة" } },
  },
  {
    id: "requests",
    topic: { en: "Emith", ar: "إيمث" },
    text: {
      en: "Every explanation, board and card Emith makes uses an Emith request. See what's left this month in Settings, under Plan.",
      ar: "كل شرح ولوح وبطاقة بتعملها إيمث بتاخذ طلب من طلبات إيمث. بتشوف شو ضايلك هالشهر بالإعدادات، تحت الخطة.",
    },
    pose: "laptop",
    action: {
      kind: "link",
      to: "/settings",
      search: { section: "plan" },
      label: { en: "See my plan", ar: "شوف خطتي" },
    },
  },
  {
    id: "tour",
    topic: { en: "Uzywa", ar: "يوزيوا" },
    text: {
      en: "Missed something? The one-minute tour of Uzywa is always under «Resources» at the top.",
      ar: "فاتك اشي؟ جولة يوزيوا بدقيقة دايمًا موجودة تحت «الموارد» فوق.",
    },
    pose: "stand",
    action: { kind: "tour", label: { en: "Take the tour", ar: "خذ الجولة" } },
  },
  {
    id: "mistakes",
    topic: { en: "Learning", ar: "التعلّم" },
    text: {
      en: "Mistakes are part of learning a language. Every wrong answer shows Emith what to explain next.",
      ar: "الغلط جزء من تعلّم أي لغة. كل جواب غلط بيفرجي إيمث شو لازم تشرحلك بعدين.",
    },
    pose: "cheer",
  },
];
