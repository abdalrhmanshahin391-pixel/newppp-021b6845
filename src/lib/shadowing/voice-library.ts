// Where the free voice lives: a folder in the public word-audio storage. One MP3 per recorded text,
// named by textKey(), and the voice model itself in pieces, for cards nobody recorded. A new
// recording of everything gets a new folder, so no old clip is ever served from a cache in its
// place. Filled from /admin/shadowing-voice.
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { WORDS_AUDIO_BUCKET } from "@/lib/path-words";

export const VOICE_FOLDER = "shadowing/v1";

export const voiceFileUrl = (file: string) =>
  `${getSupabasePublicConfig().url}/storage/v1/object/public/${WORDS_AUDIO_BUCKET}/${VOICE_FOLDER}/${file}`;
