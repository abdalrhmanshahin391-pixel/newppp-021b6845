// A lesson's name shown word by word (FreeTalk.tsx), each word a box of its own.
import { hasArabic } from "./rita-grammar-mark.ts";

/**
 * The boxes of a name. In an Arabic name the boxes run from right to left, so words of another script that
 * stand side by side («en … -ant») share one box and keep their own order.
 */
export function titleWords(title: string): string[] {
  const words = title.split(" ");
  if (!hasArabic(title)) return words;
  const boxes: string[] = [];
  let run = -1;
  for (const word of words) {
    const arabic = hasArabic(word);
    const latin =
      !arabic &&
      /[\p{Script=Latin}\p{Script=Armenian}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}]/u.test(
        word,
      );
    if (latin && run >= 0) {
      boxes.push([...boxes.splice(run), word].join(" "));
      continue;
    }
    boxes.push(word);
    if (latin) run = boxes.length - 1;
    else if (arabic) run = -1;
  }
  return boxes;
}
