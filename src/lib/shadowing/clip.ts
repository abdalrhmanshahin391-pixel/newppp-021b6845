// What a recorded clip carries besides its sound. Pure: no DOM.

import { shownWords } from "./words.ts";

/** [start, end] of each word, in seconds from the start of the clip. */
export type WordTimes = [number, number][];

/** The word times written in the MP3's tag by scripts/voice-library, or null. */
export function clipWords(data: ArrayBuffer): WordTimes | null {
  const head = new Uint8Array(data, 0, Math.min(data.byteLength, 4096));
  let text = "";
  for (const byte of head) text += String.fromCharCode(byte);
  const found = /words\0([\d. -]+)/.exec(text);
  if (!found) return null;
  const times = found[1]
    .trim()
    .split(" ")
    .map((pair) => pair.split("-").map(Number) as [number, number]);
  return times.every(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b >= a) ? times : null;
}

/** For a voice without word times: each word gets its share of the clip by its length. */
export function guessWords(text: string, seconds: number): WordTimes {
  const words = shownWords(text);
  const weight = words.map((w) => w.length + 1.5);
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  return weight.map((w) => {
    const start = at;
    at += (w / total) * seconds;
    return [start, at];
  });
}
