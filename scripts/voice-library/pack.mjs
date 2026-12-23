// Lays the recorded clips of one language end to end in one file, clips-<lang>.bin, and writes
// where each clip is to public/voice/<lang>.txt, one line a clip in the same order: the first seven
// letters of its textKey() and its length in bytes. No clip crosses a cut (PIECE); the room left
// before one is a line "- <bytes>". The site asks /api/voice for just that stretch.
//   node scripts/voice-library/pack.mjs <folder with the voice-XX.json packs>
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PIECE } from "../../src/lib/voice/voice-files.ts";

const folder = process.argv[2];
const clips = { de: new Map(), en: new Map() };
for (const file of (await readdir(folder))
  .filter((name) => /^voice-\d{2}\.json$/.test(name))
  .sort())
  for (const [name, body] of Object.entries(
    JSON.parse(await readFile(path.join(folder, file), "utf8")),
  )) {
    const [lang, key] = name.split("/");
    clips[lang].set(key.slice(0, 7), Buffer.from(body, "base64"));
  }
for (const [lang, all] of Object.entries(clips)) {
  const file = [];
  const list = [];
  let at = 0;
  const add = (key, data) => {
    file.push(data);
    list.push(`${key} ${data.length}`);
    at += data.length;
  };
  for (const [key, clip] of all) {
    const left = PIECE - (at % PIECE);
    if (clip.length > left) add("-", Buffer.alloc(left));
    add(key, clip);
  }
  await writeFile(path.join(folder, `clips-${lang}.bin`), Buffer.concat(file));
  await writeFile(`public/voice/${lang}.txt`, list.join("\n"));
  console.log(lang, all.size, "clips,", at, "bytes");
}
