import type { WordTimes } from "../shadowing/clip.ts";
import type { VoiceLang } from "./phonemes.ts";

export type MakerRequest = {
  id: number;
  lang: VoiceLang;
  /** null: only bring the voice to the device and open it. */
  text: string | null;
  /** Only fetch the voice's files for later: nothing is opened, so it costs no memory. */
  fetch?: boolean;
};
export type MakerReply =
  /** 1 = all of it is here, and it is being opened now. */
  | { id: number; kind: "progress"; share: number }
  | { id: number; kind: "open" }
  | {
      id: number;
      kind: "done";
      audio: Float32Array<ArrayBuffer>;
      rate: number;
      words: WordTimes | null;
    }
  | { id: number; kind: "failed"; reason: string };
