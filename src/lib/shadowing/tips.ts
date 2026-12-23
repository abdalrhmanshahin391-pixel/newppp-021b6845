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

/** What to show in the big square for a sound: its letters, or a word for the two that have none. */
export function soundName(sound: string): Tip {
  if (sound === "length") return { en: "long or short", ar: "طويل ولا قصير" };
  if (sound === "article") return { en: "der, die, das", ar: "der, die, das" };
  return { en: sound, ar: sound };
}

export function soundTip(sound: string, lang: ShadowLang): Tip | null {
  return (lang === "de" ? DE : EN)[sound] ?? null;
}
