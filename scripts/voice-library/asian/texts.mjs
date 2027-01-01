// The Japanese and Korean texts to record, each as [key, text, kana]: for Japanese how it is read, from
// the course's own table, so that a listener can tell a kanji read the wrong way.
//   node scripts/voice-library/asian/texts.mjs voice-texts.json <ja|ko> > lines.json
import { readFileSync } from "node:fs";
import { loadReadings, readPieces } from "../../../src/lib/japanese.ts";

const [file, lang] = process.argv.slice(2);
const KANJI = /[\u3005-\u3007\u4e00-\u9fff]/;
/** A letter that stands alone is a sign and not a word: the device's own voice says its name. */
const LETTER = /^[\u3131-\u318e]+$/;
await loadReadings();
const kana = (text) =>
  readPieces(text)
    .map((piece) => piece.reading ?? piece.text)
    .join("");
process.stdout.write(
  JSON.stringify(
    JSON.parse(readFileSync(file, "utf8"))
      [lang].filter(([, text]) => !LETTER.test(text))
      .map(([key, text]) => {
        const read = lang === "ja" ? kana(text) : "";
        return [key, text, KANJI.test(read) ? "" : read];
      }),
  ),
);
