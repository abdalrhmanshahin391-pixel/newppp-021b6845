// The voice of a words stop: the site's free voice (Thorsten for German, Heart for English, Michael
// for Armenian). Every lesson's words are recorded in it already, so an admin records nothing. A
// language it does not speak is said by the browser.
import { COURSE_LANGUAGES, courseLanguage } from "@/lib/course-language";
import { plainJapanese } from "@/lib/japanese";
import { soundOn } from "@/components/rita-study/tech-sound";
import { restAudio, wakeAudio } from "@/lib/voice/audio";
import { canSay, deviceVoice, needsOwnVoice } from "@/lib/voice/device-voice";
import { prepareVoice, sayText, SLOW } from "@/lib/voice/free-voice";
import type { VoiceLang } from "@/lib/voice/phonemes";

/** The free voice's name for a lesson's language, or null when it does not speak it. */
export const freeVoiceOf = (language: string): VoiceLang | null =>
  language === "de" || language === "en" || language === "hy" ? language : null;

/**
 * A lesson's own words are all recorded, so the voice itself is not sent for. Except in Armenian, for
 * a word that an admin added: nothing else on the device can say it.
 */
const worthBringing = (lang: VoiceLang) => lang === "hy";

/** Whether the words of a lesson in this language can be heard on this device. */
export const wordsHeard = async (language: string): Promise<boolean> =>
  freeVoiceOf(language) !== null || canSay(language);

/** Starts getting a text's voice ready (call for the next words while this one shows). */
export function prepareWord(text: string, language: string): void {
  const lang = freeVoiceOf(language);
  if (lang && text) void prepareVoice(text, lang, { bring: worthBringing(lang) });
}

function browserSay(text: string, language: string, slow: boolean) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(plainJapanese(text));
  const course = courseLanguage(language);
  const tag = course ? COURSE_LANGUAGES[course].speech : language;
  utterance.lang = tag;
  utterance.rate = slow ? 0.7 : 0.95;
  const voice = deviceVoice(tag);
  if (voice) utterance.voice = voice;
  // Another language's voice cannot read Armenian, Japanese or Korean: better nothing (see canSay).
  else if (needsOwnVoice(language)) return;
  synth.speak(utterance);
}

let saying: AbortController | null = null;

/**
 * Says a word or sentence. `asked`: the learner tapped the speaker, so it plays even with the
 * page's sounds off. A card showing by itself plays only with sounds on.
 */
export async function sayWord(
  text: string,
  language: string,
  {
    asked = false,
    slow = false,
    onStart,
  }: { asked?: boolean; slow?: boolean; onStart?: () => void } = {},
): Promise<void> {
  if (!text || (!asked && !soundOn())) return;
  if (asked) wakeAudio(); // inside the tap, before anything waits
  const lang = freeVoiceOf(language);
  if (!lang) {
    browserSay(text, language, slow);
    return;
  }
  saying?.abort();
  saying = new AbortController();
  await sayText(text, lang, {
    signal: saying.signal,
    pace: slow ? SLOW : 1,
    bring: worthBringing(lang),
    onStart,
  });
}

/** Stops the voice, and gives the sound back so that the microphone may open. */
export function stopWordVoice() {
  saying?.abort();
  saying = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  restAudio();
}
