// Korean for the lessons: which letters are Korean, how a text is said (in Latin letters, for a learner
// who does not read Hangul yet), a noun with its particle, and the orders a sentence may stand in.
// Korean writes a space between its phrases, so its text needs no signs of its own. Pure, tested with
// node (korean.test.ts).

/** Hangul for a character class: whole syllables, and the letters that stand alone (ㄱ, ㅏ). */
export const HANGUL = "\\uac00-\\ud7a3\\u3131-\\u318e";
const LETTER = new RegExp(`[${HANGUL}]`);

/** Whether a text holds Korean letters. */
export function koreanText(value: string): boolean {
  return LETTER.test(value);
}

// ---------- a noun and what is written onto it ----------

/** «이다», which is written onto its noun: 학생이에요, 학생입니다, 학생이라서. */
const TO_BE =
  "(?:이에요|예요|이세요|세요|입니다|입니까|이십니다|이야|야|이다|였어요|이었어요|였습니다|이었습니다|였다|이었다|였지만|이었지만|이고|이며|이지만|이라서|라서|이라면|라면|이라고|라고|이라는|라는|이라도|라도|이니까|니까|인데요?|인가요|일까요?|인지|이죠|죠|이지|지|이네요|네요|이거든요|인|일|이었던|였던|이요|요)";
/** The particles, longer ones first; up to three follow each other: 친구들에게서만은. */
const PARTICLE =
  "(?:들|에게서|한테서|에서|에게|한테|께서|으로서|으로써|로서|로써|으로|이라도|이랑|이나|이란|까지|부터|마다|보다|처럼|만큼|대로|밖에|조차|마저|커녕|은커녕|하고|에|께|로|랑|나|란|은|는|이|가|을|를|의|와|과|도|만|씨)";
/** What may be written onto a noun, whole: its particles, or «to be», or both. */
export const NOUN_END = `(?:${PARTICLE}{0,3}${TO_BE}?)`;

/** A meaning without the dictionary form it names: «يأكل (먹다)» as «يأكل». */
export function withoutKorean(meaning: string): string {
  if (!koreanText(meaning)) return meaning;
  const bare = meaning.replace(/\s*\([^()]*[\uac00-\ud7a3][^()]*\)/g, "").trim();
  return bare || meaning;
}

// ---------- how a text is said ----------

const FIRST = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const LAST = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
const VOWELS = "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split(" ");
const START: Record<string, string> = Object.fromEntries(
  "g kk n d tt r m b pp s ss _ j jj ch k t p h"
    .split(" ")
    .map((said, i) => [FIRST[i], said === "_" ? "" : said]),
);
/** The last letter of a syllable as it is heard when nothing changes it. */
const CLOSE: Record<string, string> = {
  ㄱ: "ㄱ",
  ㄲ: "ㄱ",
  ㅋ: "ㄱ",
  ㄳ: "ㄱ",
  ㄺ: "ㄱ",
  ㄴ: "ㄴ",
  ㄵ: "ㄴ",
  ㄶ: "ㄴ",
  ㄷ: "ㄷ",
  ㅅ: "ㄷ",
  ㅆ: "ㄷ",
  ㅈ: "ㄷ",
  ㅊ: "ㄷ",
  ㅌ: "ㄷ",
  ㅎ: "ㄷ",
  ㄹ: "ㄹ",
  ㄼ: "ㄹ",
  ㄽ: "ㄹ",
  ㄾ: "ㄹ",
  ㅀ: "ㄹ",
  ㅁ: "ㅁ",
  ㄻ: "ㅁ",
  ㅂ: "ㅂ",
  ㅍ: "ㅂ",
  ㅄ: "ㅂ",
  ㄿ: "ㅂ",
  ㅇ: "ㅇ",
};
const END: Record<string, string> = {
  ㄱ: "k",
  ㄴ: "n",
  ㄷ: "t",
  ㄹ: "l",
  ㅁ: "m",
  ㅂ: "p",
  ㅇ: "ng",
  "": "",
};
/** Two letters under one syllable: the one that stays, the one that goes on to the next vowel. */
const PAIR: Record<string, [string, string]> = {
  ㄳ: ["ㄱ", "ㅅ"],
  ㄵ: ["ㄴ", "ㅈ"],
  ㄶ: ["ㄴ", "ㅎ"],
  ㄺ: ["ㄹ", "ㄱ"],
  ㄻ: ["ㄹ", "ㅁ"],
  ㄼ: ["ㄹ", "ㅂ"],
  ㄽ: ["ㄹ", "ㅅ"],
  ㄾ: ["ㄹ", "ㅌ"],
  ㄿ: ["ㄹ", "ㅍ"],
  ㅀ: ["ㄹ", "ㅎ"],
  ㅄ: ["ㅂ", "ㅅ"],
};
const BREATH: Record<string, string> = { ㄱ: "ㅋ", ㄷ: "ㅌ", ㅂ: "ㅍ", ㅈ: "ㅊ" };
const NASAL: Record<string, string> = { ㄱ: "ㅇ", ㄷ: "ㄴ", ㅂ: "ㅁ" };

/** Words said otherwise than their letters: written here as they are heard. */
const HEARD: [RegExp, string][] = [
  [/맛없/g, "마덦"],
  [/첫인상/g, "처딘상"],
  [/깻잎/g, "깬닙"],
  [/꽃잎/g, "꼰닙"],
  [/나뭇잎/g, "나문닙"],
  [/담요/g, "담뇨"],
  [/색연필/g, "생년필"],
  [/십육/g, "심뉵"],
  [/백육/g, "뱅뉵"],
  [/알약/g, "알략"],
  [/식용유/g, "시굥뉴"],
  [/서울역/g, "서울력"],
  [/(부산|강남|시청|수원|용산|대전|잠실|인천|신촌|경복궁|종각|전철|지하철)역/g, "$1녁"],
  // Numbers: 열여섯, 스물여덟, 서른일곱 (열일곱 is said as it is written).
  [/(열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)여(섯|덟)/g, "$1녀$2"],
  [/(스물|서른|마흔|쉰|예순|일흔|여든|아흔)일곱/g, "$1닐곱"],
  [/한여름/g, "한녀름"],
  [/(의견|생산|판단|표현|결단|추진|음운|이원)(란|량|력|론)/g, "$1ㄴ$2"],
  [/못 ?잊/g, "몬닞"],
];

type Syllable = { first: string; vowel: number; last: string };

function split(syllable: string): Syllable {
  const code = syllable.charCodeAt(0) - 0xac00;
  return {
    first: FIRST[Math.floor(code / 588)],
    vowel: Math.floor((code % 588) / 28),
    last: LAST[code % 28].trim(),
  };
}

const I = VOWELS.indexOf("i");
const YEO = VOWELS.indexOf("yeo");

/** One written word, syllable by syllable, the way it is heard. */
function word(value: string): string {
  let out = "";
  const list = [...value].map(split);
  list.forEach((now, i) => {
    const next = list[i + 1];
    let last = now.last;
    if (next) {
      let go = next.first;
      const [stay, moves] = PAIR[last] ?? ["", last];
      if (moves === "ㅎ" && last && "ㄱㄷㅈ".includes(go)) {
        // 좋고, 많다, 싫지
        last = stay;
        go = BREATH[go];
      } else if (moves === "ㅎ" && last && (go === "ㅇ" || go === "ㅅ")) {
        // 좋아요, 많이, 싫어요, 좋습니다
        last = stay;
        if (go === "ㅇ" && stay) [last, go] = ["", stay];
      } else if (go === "ㅇ" && last && last !== "ㅇ") {
        last = stay;
        go = moves;
        // 같이, 굳이, 붙여요
        if (next.vowel === I || next.vowel === YEO) go = go === "ㅌ" ? "ㅊ" : go;
        if (next.vowel === I && go === "ㄷ") go = "ㅈ";
      } else if (go === "ㅎ" && last && !"ㄴㅁㅇㄹ".includes(last)) {
        const heard = moves === "ㅈ" ? "ㅈ" : CLOSE[moves];
        if (BREATH[heard]) {
          // 축하, 못해요, 입학, 닫혀요
          go = heard === "ㄷ" && (next.vowel === I || next.vowel === YEO) ? "ㅊ" : BREATH[heard];
          last = stay;
        }
      } else if (last === "ㄺ" && go === "ㄱ" && !"닭흙".includes(value[i])) last = "ㄹ"; // 읽고
      last = last && (last === "ㄼ" && value[i] === "밟" ? "ㅂ" : CLOSE[last]);
      if (go === "ㄴ" || go === "ㅁ") last = NASAL[last] ?? last;
      if (go === "ㄹ" && last && last !== "ㄹ") {
        if (last === "ㄴ") last = "ㄹ";
        else {
          last = NASAL[last] ?? last;
          go = "ㄴ";
        }
      }
      if (last === "ㄹ" && go === "ㄴ") go = "ㄹ";
      out += VOWELS[now.vowel] + END[last];
      next.first = go;
      // ㄹㄹ is written ll: 몰라요 as mollayo.
      out += last === "ㄹ" && go === "ㄹ" ? "l" : START[go];
    } else out += VOWELS[now.vowel] + END[last ? CLOSE[last] : ""];
  });
  return list.length ? START[split(value[0]).first] + out : "";
}

/** «안녕하세요, 저는 리나예요.» as "annyeonghaseyo, jeoneun rinayeyo." */
export function koreanSound(text: string): string {
  let heard = text;
  for (const [written, said] of HEARD) heard = heard.replace(written, said);
  return heard
    .replace(/([\uac00-\ud7a3])ㄴ란/g, "$1난")
    .replace(/([\uac00-\ud7a3])ㄴ량/g, "$1냥")
    .replace(/([\uac00-\ud7a3])ㄴ력/g, "$1녁")
    .replace(/([\uac00-\ud7a3])ㄴ론/g, "$1논")
    .replace(/[\uac00-\ud7a3]+/g, word);
}

/**
 * The line shown under a Korean text for a learner who does not read the letters yet; "" for a text
 * without Korean, and for one syllable or letter standing alone, where the sound is what is asked.
 */
export function koreanSoundLine(text: string): string {
  const said = text.match(/[\uac00-\ud7a3]+/g) ?? [];
  if (!said.some((part) => part.length > 1) && said.length < 2) return "";
  return koreanSound(text).trim();
}

// ---------- the orders of a sentence ----------

const TOPIC = /[\uac00-\ud7a3](?:은|는),?$/;
/** Verbs and adjectives before their noun, which look like a topic: 있는, 좋은. */
const DESCRIBES =
  /(?:있|없|하|되|가|오|보|먹|읽|쓰|사|자|주|듣|걷|타|나|부르|만드|아|모르|사귀|기다리|마시|다니|좋|많|작|높|낮|넓|좁|젊|늙|같|싶|밝|어두|깊|얕|짧|얇|굵|붉|맑|앉|입|받|찾|남|좋아하|싫어하|재미있|맛있|멋있)[은는]$/;
const PLACE =
  /[\uac00-\ud7a3](?:을|를|에|에서|에게|한테|께|까지|부터|으로|로|이|가|도|에는|에서는|에도|께서),?$/;
/** Words that end like a particle and are none: they stay with the word after them. */
const NO_PARTICLE = /^(?:이|그|저|새로|서로|바로|아주|어느|무슨|누가|언제나|내가|제가|네가)$/;
const MOVES =
  /^(?:오늘|내일|어제|지금|아까|나중에|요즘|아침|점심|저녁|주말|매일|매주|항상|자주|가끔|보통|같이|함께|혼자|빨리|천천히|누가|내가|제가|네가),?$/;
/** A verb that goes on (-고, -아서, -지만, -면 …): what stands before it belongs to it. */
const GOES_ON =
  /(?:고|서|지만|면|니까|는데|은데|ㄴ데|러|려고|다가|며|면서|도록|게|거나|지|아|어|해|던|자|때|후에|전에|동안)$/;
const HERE = /(?:에서|께서|한테서|에게서|까지)$/;

/**
 * The orders a simple sentence may stand in, itself first: the verb closes it and what it is about
 * opens it, the phrases between may change places. `null` when they are too many to list.
 */
export function koreanOrders(words: string[], most = 24): string[][] | null {
  const own = [words];
  const last = words.at(-1);
  if (!last || words.length < 3) return own;
  const between = words.slice(0, -1);
  if (between.some((w) => /[.!?…]$/.test(w))) return own;
  const plain = (w: string) => w.replace(/,$/, "");
  if (between.some((w) => !HERE.test(plain(w)) && !MOVES.test(w) && GOES_ON.test(plain(w))))
    return own;
  const opens =
    TOPIC.test(between[0]) && !DESCRIBES.test(plain(between[0])) ? between.slice(0, 1) : [];
  const groups: string[][] = [[]];
  for (const w of between.slice(opens.length)) {
    const group = groups[groups.length - 1];
    group.push(w);
    if (MOVES.test(w) || (PLACE.test(w) && !NO_PARTICLE.test(w))) groups.push([]);
  }
  // What is left belongs to the verb: 두 개 샀어요.
  const end = [...(groups.pop() ?? []), last];
  if (groups.length > 4) return null;
  const orders: string[][] = [];
  const place = (left: string[][], done: string[][]) => {
    if (!left.length) orders.push([...opens, ...done.flat(), ...end]);
    left.forEach((group, i) =>
      place([...left.slice(0, i), ...left.slice(i + 1)], [...done, group]),
    );
  };
  place(groups, []);
  const seen = new Set([words.join(" ")]);
  const list = [words];
  for (const order of orders) {
    if (seen.has(order.join(" "))) continue;
    seen.add(order.join(" "));
    list.push(order);
  }
  return list.length > most ? null : list;
}

/** A sentence put together by the learner: its own order, or another that is just as right. */
export function sameKoreanSentence(built: string[], words: string[]): boolean {
  const orders = koreanOrders(words) ?? [words];
  return orders.some((order) => order.join(" ") === built.join(" "));
}
