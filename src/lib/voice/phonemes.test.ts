// The pronunciation rules with the site's real dictionary: they must give what the recordings were
// made with (scripts/voice-library/make.py), or a card made on the device would sound different.
import assert from "node:assert/strict";
import test from "node:test";
import { phonemesOf, tidy, wordTimes, type VoiceLang } from "./phonemes.ts";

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
