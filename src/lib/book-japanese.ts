// Japanese on a book page, for the reader and its helpers: a page has no spaces between its words.
// (The lessons' Japanese says itself where its words are; a book's page does not, whoever printed it.)
// Pure, tested with node (book-japanese.test.ts).

/** Kana and kanji, with the signs written inside words (々, 〆, ー). */
const LETTERS =
  "\\u3005-\\u3007\\u3041-\\u3096\\u309d-\\u309f\\u30a1-\\u30fa\\u30fc-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff";
/** The same with Japanese punctuation, which touches the letters around it. */
const CLOSE = `${LETTERS}\\u3001-\\u3003\\u3008-\\u3011\\u3014-\\u301f\\u30fb\\uff01-\\uff5e…—―`;
const LETTER = new RegExp(`[${LETTERS}]`);
const LINE_BREAK = new RegExp(`(?<=[${CLOSE}]) *\\n *(?=[${CLOSE}])`, "g");
/** A kana sign: Chinese is written with kanji alone. */
const KANA = /[\u3041-\u3096\u30a1-\u30fa]/;

export function hasJapanese(text: string): boolean {
  return LETTER.test(text);
}

/** Whether a text is Japanese (its kana says so), and not only a name or a word in kanji. */
export function isJapanese(text: string): boolean {
  return KANA.test(text);
}

/** A sentence broken over two lines of the page reads on without a space between its letters. */
export function joinJapaneseLines(text: string): string {
  return text.replace(LINE_BREAK, "");
}

/**
 * Whether a Japanese sentence ends just before `at`: after 。, ！ or ？ (no space follows them), and
 * between two people's words, 」「.
 */
export function japaneseBreak(text: string, at: number): boolean {
  const [before = "", after = ""] = [text[at - 1], text[at]];
  if (!before || !after) return false;
  if (/[。！？]/.test(before)) return !/[。！？」』）]/.test(after);
  return /[」』]/.test(before) && /[「『]/.test(after);
}

// ---- words ------------------------------------------------------------------------------------
// The browser's (and the server's) own word breaker knows the dictionary, but cuts a verb into its
// smallest parts: 泣|い|てい|ま|した. A learner looks for the whole word, 泣いていました. So the parts
// that only bend the word before them are joined to it again; particles (は, が, を …) stay on their own.

/** Small words of their own after any word. */
const PARTICLES = new Set(
  (
    "は が を に へ と も の や か ね よ ぞ ぜ わ さ な で から まで より だけ しか ほど ばかり など って という " +
    "には では とは へは からは までは にも でも とも へも からも までも のは のが のを のに ので のも とか かも けど けれど " +
    "けれども ながら くらい ぐらい ずつ こそ さえ だ です でし でした だっ だった だろう でしょう でしょ なら なのに なので じゃ"
  ).split(" "),
);
/** Words that start with the same signs as an ending. */
const WORDS = new Set(
  (
    "いい いる いた いて いえ いいえ いつ いつも いま いっしょ いちばん いろいろ いろいろな いくら うち うん うそ ある あり あっ あった あの あれ あそこ あなた " +
    "この これ ここ こう こと こちら こっち そう その それ そこ そして そんな そちら する すぐ すると すぐに すっかり すこし たち たくさん ため ため息 たび だれ だから " +
    "できる でき できた とき ところ とても とおり どう どの どれ どこ どんな どうして どうぞ なに なる なり なっ なった ない なく なかっ なんて また まだ まるで まず まま まあ もう もの もっと " +
    "やっと やはり やっぱり よう ような ように よく よかっ よかった らしい わけ わたし みんな みな みんなで ください くださる くれ くれる つもり しかし しばらく ずっと せい ちょっと ちゃんと はず はい ふと " +
    "ほう ほか ほしい ほとんど おれ おまえ おじさん きみ ぼく やつ さん さま くん ちゃん しれ いく いき いっ いらっしゃい おじいさん おばあさん うれしい ございます すべて ほんとう"
  ).split(" "),
);
/**
 * Words written in kana, and names, that word breakers cut or run into their neighbours, though the
 * library's own Japanese books use them: ちょう|ちん, お|に.
 */
const KNOWN = new Set(
  (
    "おに おにぎり さけ さけんで さけんだ さけびました さけび さけぶ ねこ かべ まど えだ うで つぼ ひげ そで さお かぎ あかり いたち いとこ いのしし うなぎ うらなり おかみ おじいさん おばあさん おばあちゃん おとうさん おかあさん おさん おせじ おふろ おもちゃ おりひめ " +
    "かがみ かぐや姫 かみなり からだ きかい きつね きびだんご くじら けんか こいつ さいふ さとう しっぽ しりもち じゃま すすき そうじ たいこ たきぎ たたみ たぬき たまご たまごやき たもと だいこん だんご ちょうちん つばめ " +
    "どら焼き なっとう にんじん ぬか漬け ねがい のれん はだし ひこぼし ひとりごと ひみつ ひらがな ふとん ほこり まんじゅう むぎわら もみじ やさい よだれ らっこ りんご りんごあめ わすれもの わたがし わたしたち ぼくたち おまえたち " +
    "いっぱい いちもくさん がらん すばやく もちろん ゆっくり どうしても それでも かもしれない かもしれません ごめんなさい ありがとうございます ありがとうございました おはようございます " +
    "杜子春 迷亭 新七 桃太郎 海斗 太郎兵衛 石炭袋 天気輪 桂屋 閻魔 星島 与平 佐佐 芳一 巳之吉 茂作 坊っちゃん 山猫軒 吾輩"
  ).split(" "),
);
const LONGEST = Math.max(...[...KNOWN].map((word) => word.length));

/** The word breaker's parts, with the known words whole. */
function partsOf(text: string): { segment: string; index: number }[] {
  const parts = Array.from(wordBreaker()?.segment(text) ?? byScript(text));
  const out: { segment: string; index: number }[] = [];
  let done = 0;
  for (const { segment, index } of parts) {
    const stop = index + segment.length;
    // What is left of a part whose start went to a known word before it.
    let at = Math.max(index, done);
    while (at < stop) {
      let size = ENDS_IN_KANJI.test(text.slice(0, at)) ? 0 : LONGEST;
      while (size > 1 && !KNOWN.has(text.slice(at, at + size))) size -= 1;
      if (size < 2) size = stop - at;
      out.push({ segment: text.slice(at, at + size), index: at });
      at += size;
    }
    done = at;
  }
  return out;
}

/** What only bends a verb or an adjective, whole parts of it as the word breakers give them. */
const ENDING =
  /^(?:ま(?:っ|す|し|せ|した|せん|しょう|すか)?|まし(?:た|ょう|て)|ませ(?:ん|んか)|た|たい|たく|たら|たり|て|てい|ている|ていた|ていて|てる|てた|ちゃ|ちゃっ|ちゃう|ない|なかっ|なかった|なく|なくて|なけれ|なきゃ|ば|れ|れる|れば|れた|れて|られ|られる|られた|られて|せ|せる|せて|させ|させる|ず|ずに|ん|っ|った|って|ったら|う|る|し|しい|しく|しかっ|しかった|い|いた|いて|く|くて|かっ|かった|き|きい|きく|け|ける|り|え|える|ろ)$/;
/** A verb after て that goes with it: 読んで|いる, 忘れて|しまった. */
const HELPER =
  /^(?:い|いる|いた|いて|いない|いなかっ|いま|てい|しま|しまい|しまう|しまっ|しまった|くれ|くれる|くれた|もらい|もらっ|もらう|おい|おく|き|き|くる|き|みる|みて|みせ|ごらん|る)$/;
const HIRAGANA = /^[\u3041-\u3096ー]+$/;
const KATAKANA = /^[\u30a1-\u30faー]+$/;
const ENDS_IN_KANJI = /[\u3005-\u3007\u3400-\u4dbf\u4e00-\u9fff]$/;

export type JapaneseWord = { word: string; index: number };

type Segments = Iterable<{ segment: string; index: number }>;
type Breaker = { segment(text: string): Segments };
let breaker: Breaker | null | undefined;

function wordBreaker(): Breaker | null {
  if (breaker === undefined) {
    const Segmenter = (
      Intl as { Segmenter?: new (locale: string, options: { granularity: "word" }) => Breaker }
    ).Segmenter;
    breaker = Segmenter ? new Segmenter("ja", { granularity: "word" }) : null;
  }
  return breaker;
}

/** Without a word breaker: a run of kanji with the hiragana after it, or a run of katakana. */
function byScript(text: string): { segment: string; index: number }[] {
  const run =
    /[\u3005-\u3007\u3400-\u4dbf\u4e00-\u9fff]+[\u3041-\u3096]*|[\u30a1-\u30ff]+|[\u3041-\u3096]+|[^\s\u3041-\u30ff\u3400-\u9fff]+|\s+/g;
  return [...text.matchAll(run)].map((m) => ({ segment: m[0], index: m.index }));
}

/** The words of a Japanese text, whole as a learner looks them up, and where each one starts. */
export function japaneseWords(text: string): JapaneseWord[] {
  const out: JapaneseWord[] = [];
  // Whether the last word is a verb or an adjective still being put together.
  let bends = false;
  let end = -1;
  const parts = partsOf(text);
  for (let i = 0; i < parts.length; i += 1) {
    const { index } = parts[i];
    let { segment } = parts[i];
    // No word starts with っ: 上|が|っ|た is 上がった, whatever が is elsewhere.
    // Nor does a kanji's わ before ない or れる stand alone: 言|わ|なかっ|た.
    const after = parts[i + 1]?.segment ?? "";
    if (segment === "わ" && /^(?:な|れ|せ)/.test(after)) {
      i += 1;
      segment += after;
    }
    while (HIRAGANA.test(segment) && parts[i + 1]?.segment.startsWith("っ")) {
      i += 1;
      segment += parts[i].segment;
    }
    if (!/[\p{L}\p{N}々〆ー]/u.test(segment)) {
      bends = false;
      end = -1;
      continue;
    }
    const last = end === index ? out[out.length - 1] : undefined;
    end = index + segment.length;
    if (last && joins(last.word, segment, bends)) {
      last.word += segment;
      bends = true;
      continue;
    }
    out.push({ word: segment, index });
    bends = !PARTICLES.has(segment) && !KNOWN.has(segment) && /[\u3041-\u3096]$/.test(segment);
  }
  return out;
}

function joins(word: string, next: string, bends: boolean): boolean {
  if (/^ー+$/.test(next) || (KATAKANA.test(word) && KATAKANA.test(next))) return true;
  if (!HIRAGANA.test(next)) return false;
  const kanji = ENDS_IN_KANJI.test(word);
  // で|し|た, だっ|た, だ|ろう, なら|べ|ます.
  if (/(?:でし|だっ|まし)$/.test(word) && /^(?:た|ょう)/.test(next)) return true;
  if ((word === "だ" && /^ろう/.test(next)) || (word === "なら" && /^[べび]/.test(next)))
    return true;
  if (word === "で" && /^し(?:た|ょう)/.test(next)) return true;
  if (!kanji && !bends) return false;
  // Parts cut in the middle of a sound or an ending: 言っ|た, 言いま|した, くだ|さい, ござい|ます.
  if (/っ$/.test(word)) return /^[たてちとぱ]/.test(next);
  if (/ま$/.test(word) && /^(?:す|した|して|しょう|せん)/.test(next)) return true;
  if (/くだ$/.test(word) && /^さ/.test(next)) return true;
  if (/しま$/.test(word) && /^(?:い|う|え)/.test(next)) return true;
  if (kanji && /^(?:いま$|わ[なれせ]|[かがまらわ]っ|が[りるれらろ])/.test(next)) return true;
  if (/分$/.test(word) && /^か[らりるれ]/.test(next)) return true;
  if (/あ$/.test(word) && /^り/.test(next)) return true;
  if (/ん$/.test(word) && /^だ(?:り|ら)?$/.test(next)) return true;
  // 読ん|で, 飛ん|で; but 本|で.
  if (/^で(?:い|いる|いた)?$/.test(next)) return /[んい]$/.test(word) && bends;
  if (/[てで]$/.test(word) && !kanji) return HELPER.test(next) || /^(?:い|し|く|お|み)/.test(next);
  if (ENDING.test(next)) return true;
  if (PARTICLES.has(next) || WORDS.has(next)) return false;
  return kanji && next.length <= 4;
}
