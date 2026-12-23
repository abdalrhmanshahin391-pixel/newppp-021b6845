import { createFileRoute } from "@tanstack/react-router";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { WORDS_AUDIO_BUCKET } from "@/lib/path-words";
import { PIECE, pieceName, readStretch, VOICE_FILES, VOICE_RELEASE } from "@/lib/voice/voice-files";

// GitHub answers a release file with a signed address that is good for a few minutes; it is kept
// for a while so that a clip costs one trip and not two.
const signed = new Map<string, { address: string; until: number }>();
const KEEP_MS = 120_000;

async function addressOf(name: string, fresh: boolean): Promise<string> {
  const known = signed.get(name);
  if (known && !fresh && known.until > Date.now()) return known.address;
  const from = `${VOICE_RELEASE}/${name}`;
  const answer = await fetch(from, { redirect: "manual" });
  await answer.body?.cancel();
  const address = answer.headers.get("location") ?? from;
  signed.set(name, { address, until: Date.now() + KEEP_MS });
  return address;
}

/** A release that is not public any more is left alone for a while: our own copy answers at once. */
let releaseBackAt = 0;
const LEAVE_MS = 600_000;

async function fromRelease(name: string, from: number, to: number): Promise<ArrayBuffer | null> {
  if (Date.now() < releaseBackAt) return null;
  let gone = true;
  for (const fresh of [false, true]) {
    const answer = await fetch(await addressOf(name, fresh), {
      headers: { Range: `bytes=${from}-${to}` },
    }).catch(() => null);
    if (answer?.status === 206) return answer.arrayBuffer();
    gone &&= answer?.status === 404;
    await answer?.body?.cancel();
  }
  if (gone) releaseBackAt = Date.now() + LEAVE_MS;
  return null;
}

/** The site's own copy of the piece that holds the stretch. */
async function fromStorage(file: string, from: number, to: number): Promise<ArrayBuffer | null> {
  const start = from % PIECE;
  const end = start + to - from;
  const answer = await fetch(storageUrl(pieceName(file, from)), {
    headers: { Range: `bytes=${start}-${end}` },
  }).catch(() => null);
  if (answer?.status === 206) return answer.arrayBuffer();
  if (answer?.status === 200) return (await answer.arrayBuffer()).slice(start, end + 1);
  await answer?.body?.cancel();
  return null;
}

const storageUrl = (name: string) =>
  `${getSupabasePublicConfig().url}/storage/v1/object/public/${WORDS_AUDIO_BUCKET}/${name}`;

/** Copies one whole piece to the site's storage, once. What is asked for can only be ours. */
async function keep(file: string, name: string, from: number): Promise<Response> {
  const say = (text: string, status = 200) =>
    new Response(text, { status, headers: { "Cache-Control": "no-store" } });
  const there = await fetch(storageUrl(pieceName(file, from)), { method: "HEAD" });
  if (there.ok) return say("there");
  const start = from - (from % PIECE);
  const body = await fromRelease(name, start, start + PIECE - 1);
  if (!body) return say("no such piece", 404);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage
      .from(WORDS_AUDIO_BUCKET)
      .upload(pieceName(file, from), body, {
        contentType: "audio/mpeg", // the only kind this storage takes
        cacheControl: "31536000",
        upsert: true,
      });
    return error ? say("not kept", 502) : say("kept");
  } catch {
    return say("not kept", 502);
  }
}

/**
 * One stretch of the free voice's files (a recorded clip, or a piece of the voice model). Open to
 * all, like the site's pictures: it reads only the files named in VOICE_FILES, from this site's own
 * release or its own copy of it, and never across a cut. The answer never changes, so the browser
 * and the network in front of the site keep it. With `?keep` it copies the whole piece to the
 * site's storage instead (once; asking again changes nothing).
 */
export const Route = createFileRoute("/api/voice/$file/$range")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { file } = params;
        const name = Object.hasOwn(VOICE_FILES, file) ? VOICE_FILES[file] : null;
        const stretch = readStretch(params.range);
        if (!name || !stretch) return new Response("Unknown file", { status: 404 });
        const [from, to] = stretch;
        const { origin, pathname, searchParams } = new URL(request.url);
        if (searchParams.has("keep")) return keep(file, name, from);

        const shared = (globalThis as { caches?: { default?: Cache } }).caches?.default;
        const key = new Request(origin + pathname);
        const kept = await shared?.match(key).catch(() => undefined);
        if (kept) return kept;
        const body = (await fromRelease(name, from, to)) ?? (await fromStorage(file, from, to));
        if (!body)
          return new Response("Not available", {
            status: 502,
            headers: { "Cache-Control": "no-store" },
          });
        const answer = new Response(body, {
          headers: {
            "Content-Type": file.startsWith("clips") ? "audio/mpeg" : "application/octet-stream",
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
        await shared?.put(key, answer.clone()).catch(() => undefined);
        return answer;
      },
    },
  },
});
