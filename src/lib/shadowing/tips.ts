// Shadowing: how to make each sound an Arabic speaker mixes up, in one plain line.
import type { ShadowLang } from "./cards.ts";

type Tip = { en: string; ar: string };

const DE: Record<string, Tip> = {
  ü: { en: "Say “ee”, then round your lips as for “oo”.", ar: "قول ياء، وشفايفك مدوّرة زي الواو." },
  ö: {
    en: "Round your lips as for “o”, and say “e” behind them.",
    ar: "خلّي شفايفك مدوّرة زي الواو، وقول «إ» من جوّا.",
  },
  ä: {
    en: "Open your mouth a little, like the “e” in “bed”.",
    ar: "افتح ثمّك شوي، زي «أ» مايلة للياء.",
  },
  u: { en: "Push your lips forward: “oo”, not “ü”.", ar: "واو صريحة وشفايفك لقدام، مش ü." },
  o: { en: "A full round “o”, not “ö”.", ar: "واو مفتوحة ومدوّرة، مش ö." },
  ch: {
    en: "Soft air, like a whispered “h” with a smile after i and e; like خ after a, o and u.",
    ar: "بعد i وe هوا ناعم وإنت مبتسم، وبعد a وo وu زي الخاء.",
  },
  z: { en: "“ts” together, as in “cats”.", ar: "تاء وسين مع بعض: «تس»." },
  s: { en: "Before a vowel it buzzes like “z”.", ar: "قبل حرف العلّة بتنلفظ زي الزاي." },
  p: {
    en: "Close your lips and let the air pop out.",
    ar: "سكّر شفايفك وطلّع الهوا مرة وحدة، بدون صوت.",
  },
  b: { en: "Like Arabic ب, with your voice on.", ar: "زي الباء العربية بالضبط." },
  w: {
    en: "Like the English “v”: teeth on your lower lip.",
    ar: "زي حرف v: سنانك على شفتك التحتانية.",
  },
  ei: { en: "Say “eye”.", ar: "بتنلفظ «آي»." },
  ie: { en: "A long “ee”.", ar: "ياء طويلة: «إي»." },
  sch: { en: "Say “sh” with round lips.", ar: "شين، وشفايفك مدوّرة." },
  ng: {
    en: "One sound at the back, with no hard “g”.",
    ar: "صوت واحد من ورا، بدون ما تنسمع الجيم.",
  },
  length: {
    en: "One consonant: the vowel is long. Two: it is short.",
    ar: "حرف ساكن واحد: مدّ الصوت قبله. حرفين: خلّيه قصير.",
  },
  article: {
    en: "Learn the word with its der, die or das.",
    ar: "احفظ الكلمة مع der أو die أو das تبعتها.",
  },
};

const EN: Record<string, Tip> = {
  p: {
    en: "Close your lips and let the air pop out.",
    ar: "سكّر شفايفك وطلّع الهوا مرة وحدة، بدون صوت.",
  },
  b: { en: "Like Arabic ب, with your voice on.", ar: "زي الباء العربية بالضبط." },
  v: {
    en: "Teeth on your lower lip, with your voice on.",
    ar: "سنانك على شفتك التحتانية، ومعها صوت.",
  },
  f: { en: "Teeth on your lower lip, only air.", ar: "زي الفاء: هوا بدون صوت." },
  th: {
    en: "The tip of your tongue between your teeth.",
    ar: "طرف لسانك بين سنانك، زي الثاء أو الذال.",
  },
  ch: { en: "“t” and “sh” together.", ar: "تاء وشين مع بعض: «تش»." },
  sh: { en: "Like Arabic ش.", ar: "زي الشين." },
  g: { en: "From the back of your mouth, with your voice on.", ar: "زي الجيم المصرية، ومعها صوت." },
  ee: { en: "A long “ee”, and smile.", ar: "ياء طويلة وإنت مبتسم." },
  i: { en: "Short and relaxed, between “i” and “e”.", ar: "كسرة قصيرة ومرتاحة، مش ياء." },
  e: { en: "Open your mouth a little more.", ar: "افتح ثمّك أكثر من الكسرة." },
  a: { en: "Open your mouth wide, as in “cat”.", ar: "افتح ثمّك منيح، زي cat." },
  ng: {
    en: "One sound at the back, with no hard “g”.",
    ar: "صوت واحد من ورا، بدون ما تنسمع الجيم.",
  },
};

const FR: Record<string, Tip> = {
  u: {
    en: "Say “ee”, then round your lips as for “oo”.",
    ar: "قول ياء، وشفايفك مدوّرة زي الواو.",
  },
  ou: { en: "Push your lips forward: “oo”.", ar: "واو صريحة وشفايفك لقدام." },
  eu: {
    en: "Round your lips as for “o”, and say “e” behind them.",
    ar: "خلّي شفايفك مدوّرة زي الواو، وقول «إ» من جوّا.",
  },
  é: { en: "Open your mouth a little more than for “ee”.", ar: "افتح ثمّك أكثر من الياء." },
  i: { en: "A clear “ee”, and smile.", ar: "ياء صريحة وإنت مبتسم." },
  o: { en: "A full round “o”, not “oo”.", ar: "واو مفتوحة ومدوّرة، مش ضمّة." },
  an: {
    en: "Open your mouth wide and let the air out through your nose. No “n” at the end.",
    ar: "افتح ثمّك منيح وطلّع الصوت من أنفك، بدون نون بالآخر.",
  },
  on: {
    en: "Round your lips and let the air out through your nose. No “n” at the end.",
    ar: "دوّر شفايفك وطلّع الصوت من أنفك، بدون نون بالآخر.",
  },
  in: {
    en: "Smile as for “a” in “cat” and let the air out through your nose. No “n” at the end.",
    ar: "ابتسم وطلّع الصوت من أنفك، بدون نون بالآخر.",
  },
  p: {
    en: "Close your lips and let the air pop out.",
    ar: "سكّر شفايفك وطلّع الهوا مرة وحدة، بدون صوت.",
  },
  b: { en: "Like Arabic ب, with your voice on.", ar: "زي الباء العربية بالضبط." },
  v: {
    en: "Teeth on your lower lip, with your voice on.",
    ar: "سنانك على شفتك التحتانية، ومعها صوت.",
  },
  f: { en: "Teeth on your lower lip, only air.", ar: "زي الفاء: هوا بدون صوت." },
  ch: { en: "Like Arabic ش.", ar: "زي الشين." },
  j: { en: "Like the “s” in “pleasure”.", ar: "زي الجيم الشامية." },
  gn: { en: "“n” and “y” together, as in “canyon”.", ar: "نون وياء مع بعض: «ني»." },
};

const ES: Record<string, Tip> = {
  p: { en: "Close your lips, with no puff of air.", ar: "سكّر شفايفك وافتحها بدون صوت وبدون هوا." },
  b: {
    en: "Like Arabic ب. “b” and “v” are the same sound.",
    ar: "زي الباء العربية. حرف b وحرف v نفس الصوت.",
  },
  e: { en: "Open your mouth a little more than for “i”.", ar: "افتح ثمّك أكثر من الياء." },
  i: { en: "A short clear “ee”.", ar: "ياء صريحة وقصيرة." },
  o: { en: "Round and open, not “oo”.", ar: "واو مفتوحة ومدوّرة، مش ضمّة." },
  u: { en: "Push your lips forward: “oo”.", ar: "واو صريحة وشفايفك لقدام." },
  rr: { en: "Roll it, like Arabic رّ.", ar: "راء مشدّدة: «رّ»." },
  r: { en: "One light tap, like a single Arabic ر.", ar: "راء خفيفة، ضربة وحدة." },
  ñ: { en: "“n” and “y” together, as in “canyon”.", ar: "نون وياء مع بعض: «ني»." },
  j: { en: "Like Arabic خ, but softer.", ar: "زي الخاء بس أخف." },
  g: { en: "From the back of your mouth, with your voice on.", ar: "زي الجيم المصرية." },
  ch: { en: "“t” and “sh” together.", ar: "تاء وشين مع بعض: «تش»." },
  ll: { en: "Like “y” in “yes”.", ar: "زي الياء." },
  stress: {
    en: "Say the syllable with the accent mark louder. With no mark, it is usually the one before the last.",
    ar: "ارفع صوتك عند المقطع اللي عليه الشرطة. وإذا ما في شرطة، غالبًا المقطع اللي قبل الأخير.",
  },
};

const KO: Record<string, Tip> = {
  ㅓ: { en: "Open your mouth, lips not round.", ar: "افتح ثمّك وشفايفك مش مدوّرة." },
  ㅗ: { en: "Round your lips: “o”.", ar: "دوّر شفايفك: واو مدوّرة." },
  ㅏ: { en: "Open your mouth wide: “a”.", ar: "افتح ثمّك منيح: «آ»." },
  ㅡ: {
    en: "Lips flat and wide, teeth almost closed.",
    ar: "شفايفك ممدودة لورا وسنانك شبه مسكّرة، بدون تدوير.",
  },
  ㅜ: { en: "Push your lips forward: “oo”.", ar: "واو صريحة وشفايفك لقدام." },
  ㅣ: { en: "A clear “ee”.", ar: "ياء صريحة." },
  ㅕ: { en: "“y” and then ㅓ, lips not round.", ar: "ياء وبعدها ㅓ، وشفايفك مش مدوّرة." },
  ㅛ: { en: "“yo” with round lips.", ar: "«يو» وشفايفك مدوّرة." },
  plain: { en: "Soft and relaxed, with little air.", ar: "خفيف ومرتاح، مع هوا قليل." },
  tight: {
    en: "Hold your throat tight for a moment, then say it with no air.",
    ar: "شدّ حلقك لحظة، وبعدها قوله بدون هوا.",
  },
  breath: { en: "With a strong puff of air.", ar: "مع نفخة هوا قوية." },
  batchim: {
    en: "The last consonant closes the syllable: stop on it, don't let it go.",
    ar: "الحرف اللي تحت بيسكّر المقطع: وقّف عليه وما تفلته.",
  },
};

const JA: Record<string, Tip> = {
  long: {
    en: "This vowel is long: hold it for two beats.",
    ar: "انتبه لطول الصوت: الممدود بياخذ دقّتين.",
  },
  っ: {
    en: "A small っ is a silent beat: stop, then go on.",
    ar: "っ الصغيرة سكتة: وقّف دقّة وكمّل.",
  },
  ん: { en: "ん is a whole beat of its own.", ar: "ん بتاخذ دقّة كاملة لحالها." },
  つ: { en: "“ts” together, as in “cats”.", ar: "تاء وسين مع بعض: «تس»." },
  voice: {
    en: "The two small marks (゛) turn your voice on: か and が.",
    ar: "الشرطتين الصغار (゛) بيشغّلوا الصوت: か غير عن が.",
  },
};

const TIPS: Partial<Record<ShadowLang, Record<string, Tip>>> = {
  de: DE,
  en: EN,
  fr: FR,
  es: ES,
  ko: KO,
  ja: JA,
};

/** Sounds that go by a name and not by their letters. */
const NAMES: Record<string, Tip> = {
  length: { en: "long or short", ar: "طويل ولا قصير" },
  article: { en: "der, die, das", ar: "der, die, das" },
  stress: { en: "the strong syllable", ar: "المقطع القوي" },
  plain: { en: "ㄱ ㄷ ㅂ ㅈ", ar: "ㄱ ㄷ ㅂ ㅈ" },
  tight: { en: "ㄲ ㄸ ㅃ ㅆ ㅉ", ar: "ㄲ ㄸ ㅃ ㅆ ㅉ" },
  breath: { en: "ㅋ ㅌ ㅍ ㅊ", ar: "ㅋ ㅌ ㅍ ㅊ" },
  batchim: { en: "the last consonant", ar: "الحرف الأخير" },
  long: { en: "the long vowel", ar: "الصوت الممدود" },
  voice: { en: "か or が", ar: "か ولا が" },
};
export const hasName = (sound: string): boolean => Object.hasOwn(NAMES, sound);

/** What to show in the big square for a sound: its letters, or a name for the ones that have none. */
export function soundName(sound: string): Tip {
  return hasName(sound) ? NAMES[sound] : { en: sound, ar: sound };
}

export function soundTip(sound: string, lang: ShadowLang): Tip | null {
  return TIPS[lang]?.[sound] ?? null;
}
