// The browser's own voices, for the languages the site has no voice of its own for.

const tagOf = (voice: SpeechSynthesisVoice) => voice.lang?.toLowerCase().replace("_", "-") ?? "";

/** The country's own voice, else any voice of the language (a phone may have only es-MX or es-US). */
export function deviceVoice(tag: string): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const speaks = (start: string) => voices.find((voice) => `${tagOf(voice)}-`.startsWith(start));
  const wanted = tag.toLowerCase();
  return speaks(wanted) ?? speaks(`${wanted.split("-")[0]}-`);
}

/** The list of voices arrives a moment after a page opens, and on some browsers never says so. */
const VOICES_MS = 1200;

/**
 * Armenian, Japanese and Korean are said by a voice of their own or not at all: a voice of another language
 * skips their letters or guesses at them (a Chinese voice reads kanji the Chinese way).
 */
export const needsOwnVoice = (language: string): boolean => /^(?:hy|ja|ko)\b/i.test(language);

/**
 * Whether the device can say this language. Only the languages that need a voice of their own are
 * asked: few devices have one for Armenian, most have one for Japanese and Korean. Any other language is left to
 * the browser, as before.
 */
export async function canSay(language: string): Promise<boolean> {
  if (!needsOwnVoice(language)) return true;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  if (!synth.getVoices().length)
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        synth.removeEventListener?.("voiceschanged", done);
        resolve();
      };
      const timer = setTimeout(done, VOICES_MS);
      synth.addEventListener?.("voiceschanged", done);
    });
  return deviceVoice(language.slice(0, 2).toLowerCase()) !== undefined;
}
