// Puts the Repeat game's own recordings beside the site (public/voice), so the game speaks in the
// free voice from the first press, even before /admin/shadowing-voice has copied anything.
//   node scripts/bundle-repeat-voice.mjs <folder with the release's voice-XX.json packs>
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { SENTENCES, SENTENCES_DE } from "../src/lib/repeat/sentences.ts";
import { textKey } from "../src/lib/shadowing/cards.ts";

const folder = process.argv[2];
const clips = {};
for (const file of (await readdir(folder)).filter((name) => /^voice-\d{2}\.json$/.test(name)))
  Object.assign(clips, JSON.parse(await readFile(path.join(folder, file), "utf8")));
const kept = { de: [], en: [] };
let bytes = 0;
await rm("public/voice", { recursive: true, force: true });
for (const [lang, list] of Object.entries({ de: SENTENCES_DE, en: SENTENCES })) {
  await mkdir(`public/voice/${lang}`, { recursive: true });
  for (const { en: text } of list) {
    const key = textKey(text);
    const clip = clips[`${lang}/${key}`];
    if (!clip) throw new Error(`no recording for “${text}”`);
    const data = Buffer.from(clip, "base64");
    bytes += data.length;
    await writeFile(`public/voice/${lang}/${key}.mp3`, data);
    kept[lang].push(key);
  }
}
const list = (keys) => keys.map((key) => `    "${key}",`).join("\n");
await writeFile(
  "src/lib/voice/bundled.ts",
  `// The recorded clips that ship with the site (public/voice): the Repeat game's sentences, by
// textKey(). Written by scripts/bundle-repeat-voice.mjs.
export const BUNDLED: Record<"de" | "en", string[]> = {
  de: [\n${list(kept.de)}\n  ],
  en: [\n${list(kept.en)}\n  ],
};
`,
);
console.log(kept.de.length, "German,", kept.en.length, "English,", Math.round(bytes / 1024), "KB");
