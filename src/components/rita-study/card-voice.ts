// Says a flashcard in the language of the text it was made from: the site's free voice for German,
// English and Armenian where it has the words (word-voice.ts), else the device's own voice. An
// Armenian card that nobody recorded is made on the device, so getReady() starts on it early. No paid
// voice is ever asked.
import { freeVoiceOf } from "@/components/rita-lessons/words-page/word-voice";
import { browserVoice, deviceSpeaks, wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText, type Said } from "@/lib/voice/free-voice";
import { onlyThisVoice } from "@/lib/voice/maker";

/** Gets the cards about to be heard ready, in this order, where only the site's voice can say them. */
export function getReady(texts: string[], language: string): void {
  const free = freeVoiceOf(language);
  if (free && onlyThisVoice(free))
    for (const text of texts) if (text) void prepareVoice(text, free);
}

/** Call it straight from the tap: an iPad gives sound to nothing else. */
export async function hearCard(
  text: string,
  language: string,
  {
    signal,
    inCall = false,
    onStart,
  }: { signal: AbortSignal; inCall?: boolean; onStart?: () => void },
): Promise<Said> {
  const site = freeVoiceOf(language);
  if (site && onlyThisVoice(site)) {
    if (!inCall) wakeAudio();
    return sayText(text, site, { signal, inCall, onStart });
  }
  // In a call the page is set up for the microphone, which a player would take away.
  const free = inCall ? null : site;
  if (!inCall) wakeAudio();
  const speaks = await deviceSpeaks(language);
  if (free && (speaks || (await prepareVoice(text, free, { bring: false }))))
    return sayText(text, free, { signal, bring: false, onStart });
  if (signal.aborted) return "stopped";
  if (!speaks) return "no-voice";
  onStart?.();
  const heard = await browserVoice(text, language, { signal, inCall });
  return signal.aborted ? "stopped" : heard ? "said" : "blocked";
}
