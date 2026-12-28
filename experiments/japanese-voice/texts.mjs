// Every Japanese text of the lessons that can be said, with the course's own reading of its kanji:
// { key, text, pieces: [[written, reading|null], ...], kind, level, ar }.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { plainJapanese, readPieces, setReadings, japaneseText } from "../../src/lib/japanese.ts";
import { JAPANESE_READINGS } from "../../src/lib/japanese-readings.ts";
import { textKey, cleanLine } from "../../src/lib/shadowing/cards.ts";
setReadings(JAPANESE_READINGS);
const found = new Map(); const left = [];
const add = (raw, kind, level, ar) => {
  const marked = String(raw ?? ""); const text = cleanLine(plainJapanese(marked));
  if (!japaneseText(text) || /[\p{Script=Arabic}\p{Script=Latin}_/\\→←↔=+|<>*#@[\]{}~•…]/u.test(text)) { left.push(kind + "\t" + text); return; }
  const key = textKey(text);
  if (!found.has(key)) found.set(key, { key, text, marked, pieces: readPieces(marked).map((p) => [p.text, p.reading ?? null]), kind, level, ar });
};
const folder = new URL("../../supabase/migrations/", import.meta.url);
for (const name of readdirSync(folder).filter((n) => /_japanese_[abc]\d/.test(n)).sort()) {
  const level = /_japanese_(..)/.exec(name)[1];
  for (const [, body] of readFileSync(new URL(name, folder), "utf8").matchAll(/\$json\$([\s\S]*?)\$json\$/g)) {
    let rows; try { rows = JSON.parse(body); } catch { continue; }
    for (const row of Array.isArray(rows) ? rows : []) {
      for (const w of row.words ?? []) { add(w.word, "word", level, w.meaning_ar ?? w.ar ?? w.meaning); add(w.example, "example", level, w.example_ar ?? w.example_meaning_ar); }
      for (const s of row.sentences ?? []) add(s.text, "sentence", level, s.meaning_ar ?? s.ar);
      for (const c of row.content?.sections ?? []) {
        for (const e of c.explain?.examples ?? []) add(e.text, "lesson", level, e.ar ?? e.meaning_ar);
        for (const l of c.explain?.table ?? []) add(l.left, "table", level, l.ar ?? l.right);
      }
    }
  }
}
writeFileSync(process.argv[2], JSON.stringify([...found.values()]));
const by = {}; for (const t of found.values()) by[t.kind] = (by[t.kind] ?? 0) + 1;
console.log(found.size, by, "chars", [...found.values()].reduce((n, t) => n + t.text.length, 0), "left out", left.length);
console.log(left.slice(0, 25).join("\n")); console.log([...found.values()].filter((_, i) => i % 700 === 3));
