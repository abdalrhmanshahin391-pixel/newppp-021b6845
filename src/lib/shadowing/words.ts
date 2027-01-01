// The words of a text as Shadowing shows them, lights them up and marks them. Most languages write a
// space between words; Japanese does not, so its text is cut into phrases (a noun with its particle).
// Pure: no DOM.
import { foldJapanese, japaneseText, japaneseWords, WORD_GAP } from "../japanese.ts";

const KANA_ONLY = /^[\u3041-\u309fー]+$/;
/** What belongs to the word before it: a particle, or an ending of です, ます and the like. */
const JOINED =
  /^(?:は|が|を|に|へ|で|と|も|の|か|ね|よ|な|や|から|まで|より|ので|のに|には|では|でも|です|でし|でした|でしょ|でしょう|ます|まし|ました|ませ|ません|ましょ|ましょう|た|て|ん|う|だ|だっ|たい|ない|なかっ|なく|ば|れ|られ|せ|させ|さん|ください|いる|いた|います|した|して)$/;
const OPENS = /^[「『（【]/;

/** A Japanese text in phrases that together are the whole text, its unseen signs and spaces aside. */
function phrases(text: string): string[] {
  // A lesson's own text says where its phrases are: a space, or two unseen signs.
  if (text.includes(WORD_GAP) || /[^\s] [^\s]/.test(text))
    return text
      .split(/ +|\u200b\u200b/)
      .map((phrase) => phrase.replaceAll(WORD_GAP, ""))
      .filter(Boolean);
  const out: string[] = [];
  let from = 0;
  const words = japaneseWords(text);
  words.forEach(({ end }, i) => {
    // The signs after a word are its own, but for one that opens what comes next.
    let to = i === words.length - 1 ? text.length : end;
    while (to < text.length && /[^\p{L}\p{N}]/u.test(text[to]) && !OPENS.test(text[to])) to += 1;
    const piece = text.slice(from, to);
    from = to;
    const before = out.at(-1);
    const bare = piece.replace(/[^\p{L}\p{N}]+$/u, "");
    const belongs =
      before &&
      KANA_ONLY.test(bare) &&
      !/[、。！？]$/.test(before) &&
      (bare.length === 1 || JOINED.test(bare) || /[\u4e00-\u9fff]$/.test(before));
    if (belongs)
      out[out.length - 1] += piece;
    else if (piece) out.push(piece);
  });
  return out.length ? out : [text];
}

/** The words of a text, in order, as they stand on the card. */
export function shownWords(text: string): string[] {
  return japaneseText(text) ? phrases(text.trim()) : text.split(/\s+/).filter(Boolean);
}

/** What stands between two shown words: nothing in Japanese, but where the text itself has a space. */
export const betweenWords = (text: string): string =>
  japaneseText(text) && !text.includes(" ") ? "" : " ";

/** How many of the shown words have begun when a voice is at this letter of the text it was given. */
export function wordsBegun(text: string, at: number): number {
  if (!japaneseText(text)) return text.slice(0, at).split(/\s+/).filter(Boolean).length + 1;
  const spoken = text.replaceAll(WORD_GAP, "");
  let from = 0;
  let begun = 0;
  for (const word of shownWords(text)) {
    from = spoken.indexOf(word, from);
    if (from < 0 || from > at) break;
    begun += 1;
    from += word.length;
  }
  return Math.max(1, begun);
}

/** How long a text is to say, in words: for Japanese by its letters, since it writes no spaces. */
export const spokenLength = (text: string): number =>
  japaneseText(text)
    ? Math.max(1, Math.round(foldJapanese(text).replace(/[^\p{L}\p{N}]/gu, "").length / 3))
    : text.split(/\s+/).filter(Boolean).length;
