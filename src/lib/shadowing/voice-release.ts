// The free voice as the "Shadowing voice" workflow leaves it: packs of recorded clips and the voice
// model for the browser, as files of one release of the site's public repository.
export const VOICE_RELEASE =
  "https://github.com/abdalrhmanshahin391-pixel/newppp-021b6845/releases/download/shadowing-voice-v1";

/** What the admin page may ask for: the list, a pack of clips, or one of the two models. */
export const isVoiceFile = (name: string) =>
  /^(?:index\.json|voice-\d{2}\.json|(?:de|en)\.(?:onnx|json))$/.test(name);

export type VoiceIndex = {
  packs: { file: string; clips: number; bytes: number }[];
  clips: number;
  seconds: number;
};

/** The storage takes small audio files only, so the model goes up in pieces of this size. */
export const PIECE_BYTES = 1_900_000;
