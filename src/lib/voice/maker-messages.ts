import type { WordTimes } from "../shadowing/clip.ts";
import type { VoiceLang } from "./phonemes.ts";

export type MakerRequest = {
  id: number;
  lang: VoiceLang;
  text: string;
  /** Address of the folder that holds the voice model's pieces. */
  model: string;
};
export type MakerReply =
  | { id: number; kind: "progress"; share: number }
  | {
      id: number;
      kind: "done";
      audio: Float32Array<ArrayBuffer>;
      rate: number;
      words: WordTimes | null;
    }
  | { id: number; kind: "failed"; reason: string };
