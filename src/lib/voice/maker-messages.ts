import type { WordTimes } from "../shadowing/clip.ts";
import type { VoiceLang } from "./phonemes.ts";

export type MakerRequest = {
  id: number;
  lang: VoiceLang;
  /** null: only bring the voice to the device and open it. */
  text: string | null;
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
