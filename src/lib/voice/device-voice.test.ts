import assert from "node:assert/strict";
import test from "node:test";
import { speakPhrase } from "../phrase-cache.ts";
import { canSay, deviceVoice } from "./device-voice.ts";

const spoken: string[] = [];
/** A browser with voices of these languages, the list arriving late when `late`. */
function browser(langs: string[], late = false) {
  let ready = !late;
  const heard = new Set<() => void>();
  const synth = {
    getVoices: () => (ready ? langs.map((lang) => ({ lang })) : []),
    addEventListener: (_: string, listener: () => void) => heard.add(listener),
    removeEventListener: (_: string, listener: () => void) => heard.delete(listener),
    cancel() {},
    speak(said: { voice?: { lang: string }; lang: string; onend: () => void }) {
      spoken.push(said.voice?.lang ?? said.lang);
      said.onend();
    },
  };
  if (late)
    setTimeout(() => {
      ready = true;
      heard.forEach((listener) => listener());
    }, 5);
  Object.assign(globalThis, {
    window: { speechSynthesis: synth, SpeechSynthesisUtterance: class {} },
    SpeechSynthesisUtterance: class {},
  });
}

test("the country's own voice comes first, then any voice of the language, never another one", () => {
  browser(["en-US", "es_MX", "es-ES"]);
  assert.equal(deviceVoice("es-ES")?.lang, "es-ES");
  browser(["fi-FI", "es_MX"]);
  assert.equal(deviceVoice("es-ES")?.lang, "es_MX");
  assert.equal(deviceVoice("fil"), undefined);
  assert.equal(deviceVoice("hy-AM"), undefined);
});

test("Armenian needs an Armenian voice; every other language is left to the browser", async () => {
  browser(["en-US"]);
  assert.equal(await canSay("hy"), false);
  assert.equal(await canSay("fr"), true);
  browser(["en-US", "hy-AM"], true);
  assert.equal(await canSay("hy-AM"), true, "the list came a moment later");
});

test("a phrase in Armenian is never read by another language's voice", async () => {
  spoken.length = 0;
  browser(["en-US", "ru-RU"]);
  assert.equal(await speakPhrase("Բարև", "hy-AM", 1), false);
  assert.deepEqual(spoken, []);
  assert.equal(await speakPhrase("Bonjour", "fr-FR", 1), true);
  browser(["en-US", "hy-AM"]);
  assert.equal(await speakPhrase("Բարև", "hy-AM", 1), true);
  assert.deepEqual(spoken, ["fr-FR", "hy-AM"]);
});

test("Japanese is said by a Japanese voice or not at all, without the signs between words", async () => {
  spoken.length = 0;
  browser(["en-US", "zh-CN"]);
  assert.equal(await canSay("ja"), false);
  assert.equal(await speakPhrase("こんにちは", "ja-JP", 1), false);
  assert.deepEqual(spoken, []);
  browser(["en-US", "ja_JP"]);
  assert.equal(await canSay("ja"), true);
  assert.equal(await speakPhrase("わたし\u200bは リナ\u200bです。", "ja-JP", 1), true);
  assert.deepEqual(spoken, ["ja_JP"]);
});

test("Korean is said by a Korean voice or not at all", async () => {
  spoken.length = 0;
  browser(["en-US", "ja-JP"]);
  assert.equal(await canSay("ko"), false);
  assert.equal(await speakPhrase("안녕하세요", "ko-KR", 1), false);
  assert.deepEqual(spoken, []);
  browser(["en-US", "ko_KR"]);
  assert.equal(await canSay("ko"), true);
  assert.equal(await speakPhrase("안녕하세요", "ko-KR", 1), true);
  assert.deepEqual(spoken, ["ko_KR"]);
});
