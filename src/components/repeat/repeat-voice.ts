// Repeat's ears and game sounds (the shadowing page uses the same ones). The voice that says the
// sentences is in src/lib/voice/free-voice.ts.
// The learner's words are heard live by the browser's speech recogniser, so each word turns black
// the moment it is said. Browsers without one record a short clip that is transcribed once at the
// end instead.
import { recogniser, type Recognition } from "@/lib/browser-speech-recogniser";
import { ttsHeaders } from "@/lib/tts-auth";
import { audio, holdMic, speechTag } from "@/lib/voice/audio";
import type { ShadowLang } from "@/lib/shadowing/cards";

// ---------- Game sounds ----------------------------------------------------------------------

function tone(
  freq: number,
  length: number,
  volume: number,
  start = 0,
  type: OscillatorType = "sine",
) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export const repeatSounds = {
  /** The whole sentence said: a bright two-note "ding". */
  right() {
    tone(1046.5, 0.42, 0.09);
    tone(2888, 0.18, 0.025);
    tone(1567.98, 0.46, 0.08, 0.08);
    tone(4327, 0.16, 0.02, 0.08);
  },
  /** The microphone opens: a soft low "tick" so the learner knows to speak. */
  listen() {
    tone(660, 0.09, 0.04, 0, "triangle");
  },
  /** Ten cards done. */
  finished() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.4, 0.06, i * 0.09));
  },
};

// ---------- The learner's words --------------------------------------------------------------

export type HearingMode = "live" | "clip" | "none";

/** How this browser can hear the learner: live word by word, a clip at the end, or not at all. */
export function hearingMode(): HearingMode {
  if (recogniser()) return "live";
  if (typeof window !== "undefined" && "MediaRecorder" in window && navigator.mediaDevices)
    return "clip";
  return "none";
}

/**
 * Whether the learner can be heard in this language here. A clip is written down by a paid service
 * that only German and English use, and no recogniser we know of on an iPad or iPhone hears Armenian.
 */
export function canHear(lang: ShadowLang): boolean {
  const mode = hearingMode();
  if (mode !== "live") return mode === "clip" && (lang === "de" || lang === "en");
  return lang !== "hy";
}

let allowed = false;
/** Asks for the microphone once a visit, from the "Start" tap. False when it was refused. */
export async function askForMicrophone(): Promise<boolean> {
  if (allowed) return true;
  if (!navigator.mediaDevices?.getUserMedia) return hearingMode() === "live";
  // Already allowed: the recogniser opens the microphone itself. Opening it here too would switch
  // an iPad to its quiet "call" sound just as the first sentence starts.
  if (hearingMode() === "live") {
    try {
      const known = await navigator.permissions.query({ name: "microphone" as PermissionName });
      if (known.state === "granted") return true;
    } catch {
      /* this browser cannot tell: ask below */
    }
  }
  const release = holdMic();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    allowed = true;
    return true;
  } catch (error) {
    const name = (error as { name?: string })?.name;
    return !(name === "NotAllowedError" || name === "SecurityError");
  } finally {
    release();
  }
}

export type Hearing = {
  /** Stops listening; what was heard so far still arrives through `onHeard`. */
  stop(): void;
};

/**
 * "off": the device's own dictation is switched off, which the browser's recogniser needs.
 * "language": the recogniser of this device does not know the language.
 */
export type HearingEnd = "ended" | "denied" | "off" | "failed" | "language";

/**
 * Listens to the learner. `onHeard` gets everything heard so far (again with every change);
 * `onEnd` once, when listening stops for good.
 */
export function listen(opts: {
  onHeard: (text: string) => void;
  onEnd: (why: HearingEnd) => void;
  /** For the clip mode: how long to record at most. */
  maxMs: number;
  /** The language the learner speaks. */
  lang?: ShadowLang;
}): Hearing {
  const Live = recogniser();
  if (Live) return listenLive(Live, opts);
  return listenClip(opts);
}

/** The recogniser's last words can come this long after it is told to stop. */
export const LAST_WORDS_MS = 700;

function listenLive(
  Live: new () => Recognition,
  opts: { onHeard: (text: string) => void; onEnd: (why: HearingEnd) => void; lang?: ShadowLang },
): Hearing {
  let stopped = false;
  let ended = false;
  let before = "";
  let current: Recognition | null = null;
  let restarts: number[] = [];
  const release = holdMic();
  const end = (why: HearingEnd) => {
    if (ended) return;
    ended = true;
    release();
    opts.onEnd(why);
  };
  const begin = () => {
    const rec = new Live();
    current = rec;
    rec.lang = speechTag(opts.lang ?? "en");
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let latest = "";
    rec.onresult = (event) => {
      latest = Array.from(event.results, (result) => result[0]?.transcript ?? "").join(" ");
      opts.onHeard(`${before} ${latest}`.trim());
    };
    rec.onerror = (event) => {
      const error = String(event?.error ?? "");
      if (error === "not-allowed" || error === "service-not-allowed") {
        stopped = true;
        end(error === "not-allowed" ? "denied" : "off");
      } else if (error === "language-not-supported") {
        stopped = true;
        end("language");
      } else if (error === "audio-capture" || error === "network") {
        stopped = true;
        end("failed");
      }
      // "no-speech" and "aborted": the end handler decides.
    };
    rec.onend = () => {
      before = `${before} ${latest}`.trim();
      // Safari ends a "continuous" session after a pause: keep listening until told to stop,
      // but not in a tight loop when the recogniser keeps failing straight away.
      const now = Date.now();
      restarts = restarts.filter((t) => now - t < 4000);
      restarts.push(now);
      if (!stopped && restarts.length <= 4) {
        try {
          begin();
          return;
        } catch {
          /* falls through to the end */
        }
      }
      end("ended");
    };
    rec.start();
  };
  try {
    begin();
  } catch {
    end("failed");
  }
  return {
    stop() {
      stopped = true;
      try {
        current?.stop();
      } catch {
        end("ended");
      }
      // Safari does not always say that it stopped; the microphone must not stay open.
      window.setTimeout(() => {
        if (ended) return;
        try {
          current?.abort();
        } catch {
          /* already gone */
        }
        end("ended");
      }, LAST_WORDS_MS);
    },
  };
}

function listenClip(opts: {
  onHeard: (text: string) => void;
  onEnd: (why: HearingEnd) => void;
  maxMs: number;
  lang?: ShadowLang;
}): Hearing {
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let timer = 0;
  let cancelled = false;
  const chunks: Blob[] = [];
  const release = holdMic();
  const stop = () => {
    window.clearTimeout(timer);
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };
  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      release();
      opts.onEnd("denied");
      return;
    }
    if (cancelled) {
      stream.getTracks().forEach((track) => track.stop());
      release();
      opts.onEnd("ended");
      return;
    }
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onstop = async () => {
      stream?.getTracks().forEach((track) => track.stop());
      release();
      const type = recorder?.mimeType || "audio/webm";
      const clip = new Blob(chunks, { type });
      try {
        const headers = await ttsHeaders();
        if (!headers || clip.size < 2048) throw new Error("no clip");
        const form = new FormData();
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        form.append("audio", clip, `recording.${ext}`);
        form.append("language", opts.lang ?? "en");
        const response = await fetch("/api/german/score", {
          method: "POST",
          headers: { Authorization: headers.Authorization },
          body: form,
        });
        if (!response.ok) {
          const refusal = await response.json().catch(() => null);
          const alerts = await import("@/lib/emith-alerts");
          if (alerts.isEmithUsedUp(refusal)) alerts.alertEmithUsedUp(alerts.isFreeUsedUp(refusal));
          throw new Error(String(response.status));
        }
        const json = (await response.json()) as { text?: string };
        opts.onHeard(String(json.text ?? ""));
        opts.onEnd("ended");
      } catch {
        opts.onEnd("failed");
      }
    };
    recorder.start();
    timer = window.setTimeout(stop, opts.maxMs);
  })();
  return {
    stop() {
      cancelled = true;
      stop();
    },
  };
}
