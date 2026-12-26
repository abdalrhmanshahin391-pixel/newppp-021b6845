// The voice of a words stop: the site's free voice (Thorsten for German, Heart for English), the
// same one as the shadowing page. Every lesson's words are recorded in it already, so an admin
// records nothing. A language it does not speak is said by the browser. Armenian plays its
// recording where there is one (public/voice/hy.txt), else only a browser's own Armenian voice.
import { COURSE_LANGUAGES, courseLanguage } from "@/lib/course-language";
import { soundOn } from "@/components/rita-study/tech-sound";
import { restAudio, wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText, SLOW } from "@/lib/voice/free-voice";
import type { ClipLang } from "@/lib/voice/voice-files";

/** The free voice's name for a lesson's language, or null when it does not speak it. */
export const freeVoiceOf = (language: string): ClipLang | null =>
  language === "de" || language === "en" || language === "hy" ? language : null;

/** Starts getting a text's voice ready (call for the next words while this one shows). */
export function prepareWord(text: string, language: string): void {
  const lang = freeVoiceOf(language);
  if (lang && text) void prepareVoice(text, lang, { bring: false });
}

function browserSay(text: string, language: string, slow: boolean) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const course = courseLanguage(language);
  const tag = course ? COURSE_LANGUAGES[course].speech : language;
  utterance.lang = tag;
  utterance.rate = slow ? 0.7 : 0.95;
  // The country's own voice, else any voice of the language (a phone may have only es-MX or es-US).
  const voices = synth.getVoices();
  const speaks = (start: string) =>
    voices.find((v) => v.lang?.toLowerCase().replace("_", "-").startsWith(start.toLowerCase()));
  const voice = speaks(tag) ?? speaks(`${language}-`);
  if (voice) utterance.voice = voice;
  // Another language's voice would skip the Armenian letters or guess at them: better nothing.
  else if (language === "hy") return;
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
  { asked = false, slow = false }: { asked?: boolean; slow?: boolean } = {},
): Promise<void> {
  if (!text || (!asked && !soundOn())) return;
  if (asked) wakeAudio(); // inside the tap, before anything waits
  const lang = freeVoiceOf(language);
  if (!lang) {
    browserSay(text, language, slow);
    return;
  }
  saying?.abort();
  const mine = new AbortController();
  saying = mine;
  const said = await sayText(text, lang, {
    signal: mine.signal,
    pace: slow ? SLOW : 1,
    bring: false,
  });
  if (lang === "hy" && said === "blocked" && !mine.signal.aborted) browserSay(text, lang, slow);
}

/** Stops the voice, and gives the sound back so that the microphone may open. */
export function stopWordVoice() {
  saying?.abort();
  saying = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  restAudio();
}
