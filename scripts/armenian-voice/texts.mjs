// Collects every Armenian text the words pages say: each word, its example and the stop's sentences.
// Prints [[key, text]], the key being the name the site asks for a clip by (textKey).
//   node scripts/armenian-voice/texts.mjs [u01] > armenian-texts.json      (a unit: only its texts)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { textKey } from "../../src/lib/shadowing/cards.ts";
import { LEVELS, parseUnit, shownWord, SOURCE } from "../build-armenian-course-sql.mjs";

const only = process.argv[2];
const found = new Map();
const add = (text) => {
  if (!found.has(textKey(text))) found.set(textKey(text), text);
};
for (const level of Object.keys(LEVELS)) {
  const folder = join(SOURCE, level);
  if (!existsSync(folder)) continue;
  for (const file of readdirSync(folder).sort()) {
    if (!/^u\d+\.txt$/.test(file) || (only && file !== `${only}.txt`)) continue;
    const unit = parseUnit(readFileSync(join(folder, file), "utf8"), `${level}/${file}`);
    for (const stop of unit.blocks) {
      if (stop.type !== "words") continue;
      for (const word of stop.words) {
        add(shownWord(word));
        add(word.example);
      }
      for (const sentence of stop.sentences) add(sentence.text);
    }
  }
}
process.stdout.write(JSON.stringify([...found]));
