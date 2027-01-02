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
  ["Ich trinke morgens immer Kaffee.", "الصبح دايمًا بشرب قهوة."],
  ["Kommst du zum Essen?", "جاي على الأكل؟"],
  ["Der Müll muss noch raus.", "لسا لازم نطلّع الزبالة."],
  ["Wer hat an der Tür geklingelt?", "مين دق الباب؟"],
  ["Wir brauchen Brot und Milch.", "بدنا خبز وحليب."],
  ["Mein Bruder schläft noch.", "أخوي لسا نايم."],
  ["Ruf mich an, wenn du da bist.", "رن علي لما توصل."],
  ["Das Internet ist heute langsam.", "النت اليوم بطيء."],
  ["Ich habe meine Brille verloren.", "ضيعت نظارتي."],
  ["Lass uns einen Film schauen.", "خلينا نحضر فيلم."],
  ["Die Kinder spielen im Garten.", "الأولاد بيلعبوا بالحديقة."],
  ["Am Abend lese ich ein Buch.", "بالليل بقرأ كتاب."],
  ["Hilfst du mir beim Aufräumen?", "بتساعدني بالترتيب؟"],
  ["Es ist kalt, zieh eine Jacke an.", "الجو برد، البس جاكيت."],
  ["Meine Mutter backt einen Kuchen.", "أمي بتخبز كيكة."],
  ["Um zehn gehe ich ins Bett.", "الساعة عشرة بنام."],
  ["Der Tee ist noch zu heiß.", "الشاي لسا سخن كثير."],
  ["Wir feiern morgen Geburtstag.", "بكرا بنحتفل بعيد ميلاد."],
  ["Hast du den Herd ausgemacht?", "طفيت الغاز؟"],
  ["Ich bin gleich wieder da.", "هلأ برجع."],
  ["Dein Handy liegt auf dem Sofa.", "تلفونك على الكنباية."],
  ["Schlaf gut und bis morgen!", "نوم الهنا، لبكرا!"],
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
  ["Der Markt ist jeden Samstag.", "السوق كل سبت."],
  ["Was kostet das Hemd hier?", "قديش هالقميص؟"],
  ["Haben Sie das auch in Blau?", "عندكم إياه بالأزرق كمان؟"],
  ["Ich hätte gern einen Kaffee.", "بدي قهوة لو سمحت."],
  ["Die Rechnung, bitte!", "الحساب لو سمحت!"],
  ["Hier darf man nicht parken.", "ممنوع الوقوف هون."],
  ["An der Ampel rechts abbiegen.", "عند الإشارة لف يمين."],
  ["Das Kino ist gleich um die Ecke.", "السينما عند اللفة."],
  ["Wann fährt der letzte Bus?", "متى آخر باص؟"],
  ["Ich habe mich verlaufen.", "ضعت بالطريق."],
  ["Gibt es hier einen Geldautomaten?", "في صراف آلي هون؟"],
  ["Der Park ist im Frühling schön.", "الحديقة حلوة بالربيع."],
  ["Wir nehmen lieber die U-Bahn.", "خلينا ناخذ المترو أحسن."],
  ["Bitte einmal volltanken.", "عبّيها فل لو سمحت."],
  ["Die Post schließt um sechs.", "البريد بيسكر الساعة ستة."],
  ["Kennen Sie ein gutes Restaurant?", "بتعرف مطعم منيح؟"],
  ["Ich warte am Eingang auf dich.", "بستناك عند المدخل."],
  ["Das Hotel ist leider voll.", "للأسف الفندق مليان."],
  ["Zwei Kugeln Eis, bitte.", "بولتين بوظة لو سمحت."],
  ["Bis zum nächsten Mal!", "للمرة الجاي!"],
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
const cardsOf = (list, tag) => list.map(([front, back], i) => ({ id: `${tag}${i}`, front, back }));

export function lookBoard(ui) {
  const ar = ui === "ar";
  return [
    [ar ? "بيت ومدينة" : "Home and town", ar ? "بالبيت" : "At home", cardsOf(AT_HOME, "h")],
    [ar ? "بيت ومدينة" : "Home and town", ar ? "بالمدينة" : "In town", cardsOf(IN_TOWN, "t")],
    [
      ar ? "شغل ومستشفى" : "Work and hospital",
      ar ? "عند الدكتور" : "At the doctor's",
      cardsOf(AT_WORK, "w"),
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
      cardsOf([...IN_TOWN.slice(0, 9), ...AT_HOME.slice(0, 12)], "b"),
    ],
    ...rest(ui),
  ];
}

// The rest of a big board: name, how many cards in each sub-subject, and how much of it is learned.
const MORE = {
  ar: [
    ["Anatomie und Physiologie für das zweite Semester", [48, 52, 33], 0.12],
    ["السفر والمطار", [26, 22], 0.33],
    ["الأكل والمطعم", [34, 40, 30], 0.05],
    ["Hören B2", [31], 1],
    ["أفعال مع حروف الجر", [62], 0.42],
    ["التسوّق", [45], 0],
    ["الطقس", [18], 0],
    ["Familie und Freunde", [28], 0.9],
    ["الجامعة والمحاضرات", [40, 44, 36], 0.2],
    ["مقابلة الشغل", [33], 0],
    ["Redewendungen", [19], 0],
    ["الجسم والصحة", [41, 36], 0.64],
    ["الوقت والمواعيد", [26], 0.5],
    ["الرياضة", [18], 0],
    ["الأخبار", [55], 0],
    ["Kapitel 1", [40], 1],
    ["Kapitel 2", [42], 1],
    ["Kapitel 3", [38], 0.7],
    ["Kapitel 4", [44], 0.08],
    ["المواصلات", [36], 0],
    ["السكن والإيجار", [29], 0],
    ["البنك والبريد", [25], 0.3],
    ["المشاعر", [31], 0],
    ["الألوان", [12], 1],
    ["الحيوانات", [23], 0],
    ["الطبيعة", [27], 0.15],
    ["المطبخ والأدوات", [46], 0],
    ["الملابس", [35], 0],
    ["Pflege: Übergabe und Dokumentation", [50, 47], 0.04],
    ["الصفات وعكسها", [60], 0],
    ["الأرقام", [20], 1],
    ["كيف تسأل", [24], 0.2],
    ["كلمات من الكتب", [110, 64, 36], 0.03],
    ["جمل للمكالمات", [22], 0],
    ["كلمات الدرس العاشر", [30], 0],
    ["مراجعة قبل الامتحان", [58], 0.25],
  ],
};
const ENGLISH = [
  "Anatomie und Physiologie für das zweite Semester",
  "Travel and airport",
  "Food and restaurants",
  "Hören B2",
  "Verbs with prepositions",
  "Shopping",
  "Weather",
  "Familie und Freunde",
  "University and lectures",
  "Job interview",
  "Redewendungen",
  "Body and health",
  "Time and appointments",
  "Sport",
  "News",
  "Kapitel 1",
  "Kapitel 2",
  "Kapitel 3",
  "Kapitel 4",
  "Getting around",
  "Renting a flat",
  "Bank and post office",
  "Feelings",
  "Colours",
  "Animals",
  "Nature",
  "Kitchen and tools",
  "Clothes",
  "Pflege: Übergabe und Dokumentation",
  "Adjectives and opposites",
  "Numbers",
  "Asking questions",
  "كلمات من الكتب",
  "Sentences for calls",
  "Lesson ten",
  "Before the exam",
];
MORE.en = MORE.ar.map(([, ...rest], n) => [ENGLISH[n], ...rest]);
const PARTS = { ar: "الجزء", en: "Part" };
const rest = (ui) =>
  MORE[ui].flatMap(([name, parts], n) =>
    parts.map((cards, part) => [
      name,
      parts.length > 1 ? `${PARTS[ui]} ${part + 1}` : PARTS[ui],
      Array.from({ length: cards }, (_, i) => ({
        id: `x${n}-${part}-${i}`,
        front: `Das ist Satz ${i + 1} aus Heft ${n + 1}.${part + 1}.`,
        back: `جملة ${i + 1}`,
      })),
    ]),
  );

/** Where the learner stands: one session done, one half done, and a few picks used before. */
export function lookProgress(board, today, now) {
  const keys = (n) => board[n][2].map((card) => textKey(card.front));
  const marks = {};
  const say = (list, from, to, mark) => list.slice(from, to).forEach((key) => (marks[key] = mark));
  const home = [...keys(0), ...keys(1)];
  say(home, 0, 30, [2, today + 3, 0]);
  say(home, 30, 42, [1, today + 1, 0]);
  for (const n of [7, 19, 34]) marks[home[n]] = [1, today + 1, 1];
  say(keys(2), 0, 6, [1, today + 1, 0]);
  for (const [name, , share] of MORE.ar) {
    const list = board.flatMap((one, n) =>
      one[0] === name || one[0] === MORE.en[MORE.ar.findIndex((other) => other[0] === name)][0]
        ? keys(n)
        : [],
    );
    say(list, 0, Math.round(list.length * share), [2, today + 3, 0]);
    if (share > 0.1 && share < 0.6) say(list, 2, 4, [1, today + 1, 1]);
  }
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
      set(6, [board[0][0]], home, "300", 2),
      set(4, [`${board[2][0]}\n${board[2][1]}`], keys(2), "0", 26),
      set(9, [board[2][0], board[4][0]], [...keys(2), ...keys(4)], "00", 74),
    ],
  };
}
