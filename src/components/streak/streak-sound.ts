// The streak's sounds, made with Web Audio (no files): a soft "whoosh" as the flame catches, then
// a warm rising chime; a short sparkle more for a new personal best, and a tiny flick when the
// flame in the top bar is tapped. Muted from the speaker button in the pop-up (kept in this
// browser). Browsers keep sound off until the page has been touched once: when that is still the
// case, the pop-up plays it on the first touch instead (see StreakCelebration).

const MUTE_KEY = "uz-streak-muted";
let context: AudioContext | null = null;

export function streakMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setStreakMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* kept for this visit only */
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context ??= new Ctor();
  } catch {
    return null;
  }
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}

/** Whether a sound would be heard now (the browser has let this page make sound). */
export function soundReady(): boolean {
  const ctx = audio();
  return !!ctx && ctx.state === "running";
}

function bell(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  at: number,
  volume: number,
  length = 0.9,
) {
  for (const [ratio, share] of [
    [1, 1],
    [2, 0.28],
    [3.01, 0.12],
  ] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * ratio, at);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume * share, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length / ratio);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

function whoosh(ctx: AudioContext, out: AudioNode, at: number, length: number, volume: number) {
  const frames = Math.floor(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(320, at);
  band.frequency.exponentialRampToValueAtTime(2600, at + length * 0.7);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + length * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  noise.connect(band).connect(gain).connect(out);
  noise.start(at);
  noise.stop(at + length + 0.02);
}

function master(ctx: AudioContext) {
  const gain = ctx.createGain();
  gain.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  gain.connect(comp).connect(ctx.destination);
  return gain;
}

export const streakSounds = {
  /** The pop-up: the flame catches, then the chime rises (and sparkles for a record). */
  celebrate(record: boolean) {
    if (streakMuted()) return;
    const ctx = audio();
    if (!ctx) return;
    const out = master(ctx);
    const t = ctx.currentTime + 0.03;
    whoosh(ctx, out, t, 0.55, 0.16);
    // C major, rising: C5 E5 G5 C6, then a soft high G to finish.
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      bell(ctx, out, f, t + 0.32 + i * 0.09, 0.11),
    );
    bell(ctx, out, 1567.98, t + 0.32 + 4 * 0.09 + 0.05, 0.06, 1.4);
    if (record) {
      [1318.5, 1567.98, 2093, 2637].forEach((f, i) =>
        bell(ctx, out, f, t + 1.05 + i * 0.06, 0.05, 0.6),
      );
    }
  },
  /** Tapping the flame in the top bar: a tiny flick. */
  flick() {
    if (streakMuted()) return;
    const ctx = audio();
    if (!ctx || ctx.state !== "running") return;
    const out = master(ctx);
    const t = ctx.currentTime + 0.01;
    whoosh(ctx, out, t, 0.22, 0.07);
    bell(ctx, out, 987.77, t + 0.06, 0.035, 0.35);
  },
};
