// The one audio context of the speaking pages (Repeat and Shadowing), woken by their "Start" tap
// (iPad needs a tap before anything can sound), and the browser's own voice as the last resort.

/** The language tag speech recognisers and browser voices go by. */
export const SPEECH_TAG: Record<"en" | "de", string> = { en: "en-US", de: "de-DE" };

let ctx: AudioContext | null = null;

export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx && (ctx.state as string) === "closed") ctx = null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

/** Called from the "Start" tap: wakes the audio so Uzywa's first sentence is not silent. */
export function wakeAudio(): void {
  const c = audio();
  if (!c) return;
  // A silent tick inside the tap unlocks playback on iPad and iPhone.
  const buffer = c.createBuffer(1, 1, 22050);
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.connect(c.destination);
  source.start();
}

/** Plays a clip from `from` seconds; resolves when it has finished (or was stopped). */
export async function playBuffer(
  buffer: AudioBuffer,
  signal: AbortSignal,
  from = 0,
  /** Told where the clip is, in seconds, on every frame drawn while it plays. */
  onTime?: (seconds: number) => void,
): Promise<void> {
  const c = audio();
  if (!c || signal.aborted) return;
  await new Promise<void>((resolve) => {
    const source = c.createBufferSource();
    const gain = c.createGain();
    gain.gain.value = 1;
    source.buffer = buffer;
    source.connect(gain).connect(c.destination);
    let frame = 0;
    const finish = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
      finish();
    };
    source.onended = finish;
    signal.addEventListener("abort", stop);
    source.start(0, from);
    if (onTime) {
      const began = c.currentTime;
      const tick = () => {
        onTime(from + c.currentTime - began);
        frame = requestAnimationFrame(tick);
      };
      tick();
    }
  });
}

/** The browser's own voice; resolves when it has finished (or was stopped). */
export function browserVoice(text: string, signal: AbortSignal, lang: "en" | "de"): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_TAG[lang];
    utterance.rate = 0.95;
    const tag = SPEECH_TAG[lang].toLowerCase();
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().replace("_", "-") === tag);
    if (voice) utterance.voice = voice;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(guard);
      resolve();
    };
    // Some browsers never fire "end": finish after a generous guess of the sentence's length.
    const guard = window.setTimeout(finish, 1500 + text.length * 120);
    utterance.onend = finish;
    utterance.onerror = finish;
    signal.addEventListener("abort", () => {
      synth.cancel();
      finish();
    });
    synth.speak(utterance);
  });
}
