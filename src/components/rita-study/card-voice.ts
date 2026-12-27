// Says a flashcard in the language of the text it was made from: the site's free voice for German and
// English where it has the words (word-voice.ts), else the device's own voice. No paid voice is
// ever asked.
import { freeVoiceOf } from "@/components/rita-lessons/words-page/word-voice";
import { browserVoice, deviceSpeaks, wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText } from "@/lib/voice/free-voice";

/** "blocked": nothing was heard. "no-voice": this device cannot say the language. */
export type CardHeard = "said" | "stopped" | "blocked" | "no-voice";

/** Call it straight from the tap: an iPad gives sound to nothing else. */
export async function hearCard(
  text: string,
  language: string,
  { signal, inCall = false }: { signal: AbortSignal; inCall?: boolean },
): Promise<CardHeard> {
  // In a call the page is set up for the microphone, which a player would take away.
  const free = inCall ? null : freeVoiceOf(language);
  if (!inCall) wakeAudio();
  const speaks = await deviceSpeaks(language);
  if (free && (speaks || (await prepareVoice(text, free, { bring: false }))))
    return sayText(text, free, { signal, bring: false });
  if (signal.aborted) return "stopped";
  if (!speaks) return "no-voice";
  const heard = await browserVoice(text, language, { signal, inCall });
  return signal.aborted ? "stopped" : heard ? "said" : "blocked";
}
