// A board of real sentences and a learner in the middle of it, for the pictures of /shadowing.
// Used by check-shadowing.mjs (the jobs whose name starts with "look-").
import { textKey } from "../src/lib/shadowing/cards.ts";

const AT_HOME = [
  ["Ich stehe jeden Tag um sieben Uhr auf.", "بصحى كل يوم الساعة سبعة."],
  ["Kannst du bitte das Fenster aufmachen?", "ممكن تفتح الشباك لو سمحت؟"],
  ["Wo hast du den Schlüssel hingelegt?", "وين حطيت المفتاح؟"],
  ["Heute koche ich für meine Familie.", "اليوم بدي أطبخ لعيلتي."],
  ["Der Kühlschrank ist schon wieder leer.", "التلاجة فضيت كمان مرة."],
  ["Mach bitte das Licht aus!", "اطفي الضو لو سمحت!"],
  ["Ich räume am Wochenende die Küche auf.", "برتب المطبخ بنهاية الأسبوع."],
  ["Unsere Nachbarn sind sehr nett.", "جيراننا كثير لطاف."],
  ["Die Wohnung liegt im dritten Stock.", "الشقة بالطابق الثالث."],
  ["Hast du gut geschlafen?", "نمت منيح؟"],
  ["Ich muss noch die Wäsche waschen.", "لسا لازم أغسل الغسيل."],
  ["Das Bad ist gerade besetzt.", "الحمام مشغول هلأ."],
  ["Wir essen meistens um acht.", "غالبًا بنتعشى الساعة ثمانية."],
  ["Stell die Teller auf den Tisch.", "حط الصحون على الطاولة."],
  ["Die Heizung funktioniert nicht.", "التدفئة مش شغالة."],
];
const IN_TOWN = [
  ["Einen schönen Tag noch!", "يومك سعيد!"],
  ["Die Straße ist schön.", "الشارع حلو."],
  ["Der Zug hat zehn Minuten Verspätung.", "القطار متأخر عشر دقايق."],
  ["Ich möchte bitte zahlen.", "بدي أدفع لو سمحت."],
  ["Entschuldigung, wo ist der Bahnhof?", "لو سمحت، وين محطة القطار؟"],
  ["Gehen Sie geradeaus und dann links.", "امشي دغري وبعدين شمال."],
  ["Eine Fahrkarte nach Köln, bitte.", "تذكرة على كولن لو سمحت."],
  ["Nach der Brücke ist die Kirche.", "بعد الجسر في الكنيسة."],
  ["Hält der Bus am Krankenhaus?", "الباص بيوقف عند المستشفى؟"],
  ["Ich suche eine Apotheke in der Nähe.", "بدوّر على صيدلية قريبة."],
  ["Kann ich mit Karte bezahlen?", "بقدر أدفع بالبطاقة؟"],
  ["Ist dieser Platz noch frei?", "هالمكان لسا فاضي؟"],
  ["Wir treffen uns vor dem Rathaus.", "بنلتقي قدام البلدية."],
  ["Das Museum öffnet erst um zehn.", "المتحف بيفتح الساعة عشرة."],
  ["Wie komme ich zum Flughafen?", "كيف بوصل على المطار؟"],
];
const AT_WORK = [
  ["Wo tut es Ihnen weh?", "وين بوجعك؟"],
  ["Atmen Sie bitte tief ein.", "خذ نفس عميق لو سمحت."],
  ["Seit wann haben Sie Fieber?", "من متى عندك حرارة؟"],
  ["Ich messe jetzt Ihren Blutdruck.", "هلأ بقيسلك الضغط."],
  ["Nehmen Sie die Tabletten nach dem Essen.", "خذ الحبوب بعد الأكل."],
  ["Die Besprechung beginnt um neun.", "الاجتماع بيبلش الساعة تسعة."],
  ["Können Sie das bitte wiederholen?", "ممكن تعيدها لو سمحت؟"],
  ["Ich arbeite seit zwei Jahren hier.", "بشتغل هون من سنتين."],
  ["Haben Sie Erfahrung mit Patienten?", "عندك خبرة مع المرضى؟"],
  ["Der Patient liegt in Zimmer zwölf.", "المريض بغرفة اثنعش."],
];
/** More of the same with other times and places, so that the sessions fill up. */
const more = (list, n) =>
  Array.from({ length: n }, (_, i) => {
    const [front, back] = list[i % list.length];
    const turn = Math.floor(i / list.length);
    if (!turn) return [front, back];
    const before = ["Morgen sagt sie:", "Er fragt oft:", "Gestern hieß es:", "Sie meint:"][
      turn - 1
    ];
    return [`${before} ${front}`, back];
  }).map(([front, back], i) => ({ id: `${list[0][0].slice(0, 3)}${i}`, front, back }));

export function lookBoard(ui) {
  const ar = ui === "ar";
  return [
    [ar ? "بيت ومدينة" : "Home and town", ar ? "بالبيت" : "At home", more(AT_HOME, 62)],
    [ar ? "بيت ومدينة" : "Home and town", ar ? "بالمدينة" : "In town", more(IN_TOWN, 58)],
    [
      ar ? "شغل ومستشفى" : "Work and hospital",
      ar ? "عند الدكتور" : "At the doctor's",
      more(AT_WORK, 44),
    ],
    [
      ar ? "محادثة القهوة" : "Coffee talk",
      ar ? "تعارف" : "Meeting people",
      [
        ["Guten Morgen!", "صباح الخير!"],
        ["Wie geht es dir?", "كيف حالك؟"],
        ["Ich heiße Lina.", "اسمي لينا."],
        ["Woher kommst du?", "من وين إنت؟"],
        ["Ich komme aus Jordanien.", "أنا من الأردن."],
        ["Bis später, tschüss!", "بشوفك بعدين، مع السلامة!"],
      ].map(([front, back], i) => ({ id: `c${i}`, front, back })),
    ],
    [
      ar ? "امتحان B1" : "Exam B1",
      ar ? "الجزء الشفهي" : "Speaking part",
      more(AT_WORK.slice().reverse(), 27),
    ],
  ];
}

/** Where the learner stands: one session done, one half done, and a few picks used before. */
export function lookProgress(board, today, now) {
  const keys = (n) => board[n][2].map((card) => textKey(card.front));
  const marks = {};
  const say = (list, from, to, mark) => list.slice(from, to).forEach((key) => (marks[key] = mark));
  const home = [...keys(0), ...keys(1)];
  say(home, 0, 30, [2, today + 3, 0]);
  say(home, 30, 42, [1, today + 1, 0]);
  for (const n of [7, 19, 33]) marks[home[n]] = [1, today + 1, 1];
  say(keys(2), 0, 11, [1, today + 1, 0]);
  say(keys(4), 0, 19, [3, today + 7, 0]);
  const set = (at, from, list, done, hours) => ({
    id: `s${(now - at * 86_400_000).toString(36)}`,
    kind: "mix",
    from,
    cards: list.map((key) => key.slice(0, 7).padEnd(7, ".")).join(""),
    done,
    used: now - hours * 3_600_000,
    times: { 0: [now - at * 86_400_000, now - hours * 3_600_000] },
  });
  return {
    marks,
    sets: [
      set(6, [board[0][0]], home, "3000", 2),
      set(4, [`${board[2][0]}\n${board[2][1]}`], keys(2), "00", 26),
      set(9, [board[4][0]], keys(4), "0", 74),
    ],
  };
}
