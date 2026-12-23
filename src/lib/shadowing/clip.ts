// What a recorded clip carries besides its sound, and slowing speech down without
// lowering the voice. Pure: no DOM.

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
  const words = text.split(/\s+/).filter(Boolean);
  const weight = words.map((w) => w.length + 1.5);
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  let at = 0;
  return weight.map((w) => {
    const start = at;
    at += (w / total) * seconds;
    return [start, at];
  });
}

/**
 * Speech at `speed` (0.75 = slower) with the same pitch: short overlapping pieces are laid down
 * further apart, each one shifted a few milliseconds to where its wave lines up with the last.
 */
export function stretch(input: Float32Array, rate: number, speed: number): Float32Array {
  const size = Math.round(rate * 0.04);
  const hop = size >> 1;
  const search = Math.round(rate * 0.008);
  if (input.length < size * 3) return input;
  const output = new Float32Array(Math.ceil(input.length / speed) + size);
  const fade = Float32Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
  );
  let from = 0;
  let written = 0;
  for (let at = 0; ; at += hop) {
    const ideal = Math.round(at * speed);
    if (ideal + size + search >= input.length) break;
    if (at > 0) {
      // The piece that would follow the last one naturally, to line the next one up with.
      const next = from + hop;
      let best = -Infinity;
      let chosen = ideal;
      for (let shift = -search; shift <= search; shift += 2) {
        const start = ideal + shift;
        if (start < 0) continue;
        let match = 0;
        for (let i = 0; i < hop; i += 4) match += input[start + i] * input[next + i];
        if (match > best) {
          best = match;
          chosen = start;
        }
      }
      from = chosen;
    }
    for (let i = 0; i < size; i += 1) {
      // The very first half has nothing before it to fade in from.
      output[at + i] += input[from + i] * (at === 0 && i < hop ? 1 : fade[i]);
    }
    written = at + size;
  }
  return output.subarray(0, written);
}
