// The pronunciation rules with the site's real dictionary: they must give what the recordings were
// made with (scripts/voice-library/make.py), or a card made on the device would sound different.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  asRead,
  fromPause,
  leadFor,
  phonemesOf,
  tidy,
  wordTimes,
  type VoiceLang,
} from "./phonemes.ts";

const { default: start } = await import(
  new URL("../../../public/voice-engine/espeak-ng.js", import.meta.url).href
);
const speaker = new (await start()).eSpeakNGWorker();
const dictionary = (text: string, lang: VoiceLang) => {
  speaker.set_voice(lang === "de" ? "de" : "en-us", "", 0, 0, 0);
  return (speaker.synthesize_and_get_phonemes(text, () => false) as string).replace(
    /\s*\n\s*/g,
    " ",
  );
};

test("German sounds are the ones the recordings use", () => {
  for (const [text, sounds] of [
    [
      "Es ist zehn Uhr. Der Zug wird jetzt wohl in Bremen sein.",
      "ɛsɪst ʦˈeːn ˈuːɾ. dɛɾ ʦˈuːk vˌɪɾt jˌɛʦt vˈoːl ɪn bɾˈeːmən zIn.",
    ],
    ["Eine gute Dämmung spart Heizkosten.", "ˌInə ɡˈuːtə dˈɛmʊŋ ʃpˈaɾt hˈIʦkɔstən."],
    ["Die Artenvielfalt nimmt weltweit ab.", "diː ˈaɾtənvˌiːlfalt nˈɪmt vˈɛltvIt ˈap."],
  ])
    assert.equal(phonemesOf(text, "de", dictionary), sounds);
});

test("a lone word is said as a finished word, and known slips are put right", () => {
  assert.match(phonemesOf("weglegen", "de", dictionary), /vˈɛklˌeːɡən\.$/);
  assert.ok(phonemesOf("die Hütte –", "de", dictionary).includes("ʏ"));
});

test("English uses the voice's own letters", () => {
  const said = phonemesOf("The weather is nice today.", "en", dictionary);
  assert.match(said, /ð/);
  assert.doesNotMatch(said, /[ː_()ɚ]/);
});

// Armenian's own files are added to a dictionary of its own, as maker.worker.ts does.
const armenian = await start();
const SOUNDS = "/usr/share/espeak-ng-data";
const words = readFileSync(new URL("../../../public/voice-engine/hy_dict.bin", import.meta.url));
armenian.FS_createPath("/", `${SOUNDS.slice(1)}/lang/ine`, true, true);
armenian.FS_createDataFile(SOUNDS, "hy_dict", new Uint8Array(words), true, true, true);
const about = new TextEncoder().encode("name Armenian (East Armenia)\nlanguage hy\n");
armenian.FS_createDataFile(`${SOUNDS}/lang/ine`, "hy", about, true, true, true);
const armenianSpeaker = new armenian.eSpeakNGWorker();
armenianSpeaker.set_voice("hy", "", 0, 0, 0);
const armenianDictionary = (text: string) =>
  (armenianSpeaker.synthesize_and_get_phonemes(text, () => false) as string).replace(
    /\s*\n\s*/g,
    " ",
  );

// French and Spanish are added in the same way, each to a dictionary of its own.
for (const [lang, about, lines] of [
  [
    "fr",
    "name French (France)\nlanguage fr-fr\nlanguage fr\n\ndictrules 1\ntunes s3 c3 q3 e3\n",
    [
      ["Ma grand-mère est gentille.", "ma ɡʁˈɑ̃mˈɛʁ ɛ ʒɑ̃tˈij."],
      ["L'eau est froide.", "lˈo ɛ fʁwˈad."],
      ["Et toi?", "e twˈa?"],
    ],
  ],
  [
    "es",
    "name Spanish (Spain)\nlanguage es\ndictrules 1\ntunes s6 c6 q6 e6\n",
    [["El niño está celoso de su hermana.", "el nˈiɲo estˈa θelˈoso ðe su eɾmˈana."]],
  ],
] as const) {
  const romance = await start();
  const dict = readFileSync(
    new URL(`../../../public/voice-engine/${lang}_dict.bin`, import.meta.url),
  );
  romance.FS_createPath("/", `${SOUNDS.slice(1)}/lang/roa`, true, true);
  romance.FS_createDataFile(SOUNDS, `${lang}_dict`, new Uint8Array(dict), true, true, true);
  const text = new TextEncoder().encode(about);
  romance.FS_createDataFile(`${SOUNDS}/lang/roa`, lang, text, true, true, true);
  const voice = new romance.eSpeakNGWorker();
  voice.set_voice(lang, "", 0, 0, 0);
  const says = (line: string) =>
    (voice.synthesize_and_get_phonemes(line, () => false) as string).replace(/\s*\n\s*/g, " ");
  test(`${lang}: the sounds are the ones the recordings use`, () => {
    for (const [line, sounds] of lines) assert.equal(phonemesOf(line, lang, says), sounds);
  });
}

test("Armenian sounds, in the letters that the voice says best", () => {
  for (const [text, sounds] of [
    ["Քանի՞ տարեկան է քո եղբայրը։", "kʰanˈi tˌaɾekˈan e kʰˈo jeʁbˈajɾə?"],
    ["ճաշ՝ ծառ, ցուրտ", "ʧˈaʃ, ʦˈar, ʦʰˈurt."],
    ["ժամը 10-ին", "ʒˈamə tˈasəˈin."],
    ["դուռ – դռներ", "dˈur, dərnˈer."],
  ])
    assert.equal(phonemesOf(text, "hy", armenianDictionary), sounds);
});

test("an Armenian word is said after a few others, a sentence is not", () => {
  const symbols = (text: string) => [...phonemesOf(text, "hy", armenianDictionary)];
  assert.match(leadFor(symbols("տուն"), "hy", armenianDictionary), /^himˈa .*bˈarə, $/);
  assert.equal(leadFor(symbols("Ես ուզում եմ սուրճ խմել։"), "hy", armenianDictionary), "");
  assert.equal(leadFor([..."haʊs"], "en", dictionary), "");
});

test("a word is cut out at the end of the pause before it", () => {
  const wave = new Float32Array(24000).fill(0.2);
  wave.fill(0.0001, 6000, 9600);
  const at = fromPause(wave, 3000, 14000);
  assert.ok(at > 8900 && at <= 9600, String(at));
});

test("word times follow the symbols, or are left out when they disagree", () => {
  const times = wordTimes("ab c", [..."ab c"], [2, 1, 1, 1, 1, 2], 8);
  assert.deepEqual(times, [
    [2, 4],
    [5, 6],
  ]);
  assert.equal(wordTimes("ab c d", [..."ab c"], [2, 1, 1, 1, 1, 2], 8), null);
  assert.equal(wordTimes("ab c", [..."ab c"], [1, 1], 8), null);
});

test("silence is cut and the loudness evened", () => {
  const rate = 24000;
  const wave = new Float32Array(rate * 2);
  for (let i = rate * 0.5; i < rate * 1.5; i += 1) wave[i] = 0.01 * Math.sin(i / 8);
  const { audio, start } = tidy(wave, rate);
  assert.ok(Math.abs(start - 0.44) < 0.03);
  assert.ok(audio.length / rate < 1.25);
  assert.ok(audio.reduce((n, v) => Math.max(n, Math.abs(v)), 0) > 0.1);
});

test("French: what the dictionary would read as English is written the way it is said", () => {
  assert.equal(asRead("J'ai mal au dos.", "fr"), "J'ai mal au dau.");
  assert.equal(asRead("J'habite à Amman.", "fr"), "J'habite à ammane.");
  assert.equal(asRead("Tu devrais dormir plus, non?", "fr"), "Tu devrais dormir pluss, non?");
  for (const same of ["Je ne dors plus.", "de plus en plus", "une dose", "le fils", "Rome"])
    assert.equal(asRead(same, "fr"), same);
  assert.equal(asRead("el dos de mayo", "es"), "el dos de mayo");
});
