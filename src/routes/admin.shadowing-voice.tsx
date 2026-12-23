import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AudioLines, Loader2, X } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/legacy-client";
import { WORDS_AUDIO_BUCKET } from "@/lib/path-words";
import { VOICE_FOLDER, voiceFileUrl } from "@/lib/shadowing/voice-library";
import { PIECE_BYTES, type VoiceIndex } from "@/lib/shadowing/voice-release";

export const Route = createFileRoute("/admin/shadowing-voice")({
  head: () => ({
    meta: [{ title: "صوت الشادوينق — Uzywa" }, { name: "robots", content: "noindex" }],
  }),
  component: ShadowingVoice,
});

const AT_ONCE = 8;
/** What this device already copied, so stopping and coming back carries on where it was. */
const DONE_KEY = `uzywa-voice-copied:${VOICE_FOLDER}`;
const readDone = (): string[] => {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(DONE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
};

type Progress = { step: string; share: number };

async function download(file: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(`/api/admin/voice-pack?file=${file}`, {
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    signal,
  });
  if (response.status === 404) throw new Error("ملفات الصوت لسا مش جاهزة على GitHub.");
  if (!response.ok) throw new Error(`ما قدرنا ننزّل ${file} (${response.status}).`);
  return response.arrayBuffer();
}

async function upload(path: string, body: Uint8Array<ArrayBuffer>): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const { error } = await supabase.storage
      .from(WORDS_AUDIO_BUCKET)
      .upload(`${VOICE_FOLDER}/${path}`, new Blob([body], { type: "audio/mpeg" }), {
        contentType: "audio/mpeg",
        cacheControl: "31536000",
        upsert: true,
      });
    if (!error) return;
    if (attempt === 3) throw new Error(`ما زبط رفع ملف: ${error.message}`);
    await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
  }
}

/** Runs the uploads a few at a time; stops at the first that will not go up. */
async function uploadAll(
  files: [string, () => Uint8Array<ArrayBuffer>][],
  signal: AbortSignal,
  tell: (share: number) => void,
): Promise<void> {
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (next < files.length) {
        if (signal.aborted) throw new DOMException("stopped", "AbortError");
        const [path, body] = files[next];
        next += 1;
        await upload(path, body());
        done += 1;
        tell(done / files.length);
      }
    }),
  );
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * One press copies the free voice of the shadowing page and the Repeat game to the site's own
 * word-audio storage: the voice model first (it can say any card), then the recorded clips.
 */
function ShadowingVoice() {
  const { isAdmin, loading } = useAuth();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [there, setThere] = useState<boolean | null>(null);
  const [finished, setFinished] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const working = progress !== null;

  useEffect(() => {
    void fetch(voiceFileUrl("ready.mp3"), { cache: "no-store" })
      .then((response) => setThere(response.ok))
      .catch(() => setThere(false));
  }, [finished]);
  // Closing the tab half-way would lose the pack being sent: the browser asks first.
  useEffect(() => {
    if (!working) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [working]);

  async function copy() {
    const controller = new AbortController();
    const { signal } = controller;
    stop.current = controller;
    setError("");
    try {
      setProgress({ step: "بنشوف شو في ملفات", share: 0 });
      const text = (data: ArrayBuffer) => new TextDecoder().decode(data);
      const index = JSON.parse(text(await download("index.json", signal))) as VoiceIndex;
      const done = new Set(readDone());
      const steps = 2 + index.packs.length;
      let step = 0;
      const during = async (
        id: string,
        name: string,
        work: (tell: (s: number) => void) => Promise<void>,
      ) => {
        const tell = (share: number) => setProgress({ step: name, share: (step + share) / steps });
        tell(0);
        if (!done.has(id)) {
          await work(tell);
          done.add(id);
          window.localStorage.setItem(DONE_KEY, JSON.stringify([...done]));
        }
        step += 1;
      };
      for (const [lang, name] of [
        ["de", "صوت Thorsten للألماني"],
        ["en", "صوت الإنجليزي"],
      ]) {
        await during(`model-${lang}`, name, async (tell) => {
          const about = JSON.parse(text(await download(`${lang}.json`, signal))) as object;
          const model = new Uint8Array(await download(`${lang}.onnx`, signal));
          const pieces = Math.ceil(model.length / PIECE_BYTES);
          await uploadAll(
            Array.from({ length: pieces }, (_, i) => [
              `engine/${lang}-${String(i).padStart(2, "0")}.mp3`,
              () => model.slice(i * PIECE_BYTES, (i + 1) * PIECE_BYTES),
            ]),
            signal,
            tell,
          );
          // Written last: a page that finds it can count on every piece being there.
          const card = JSON.stringify({
            ...about,
            pieces,
            bytes: model.length,
            piece: PIECE_BYTES,
          });
          await upload(`engine/${lang}.mp3`, new TextEncoder().encode(card));
        });
      }
      for (const [i, pack] of index.packs.entries()) {
        await during(
          pack.file,
          `الكلمات والجمل، دفعة ${i + 1} من ${index.packs.length}`,
          async (tell) => {
            const clips = JSON.parse(text(await download(pack.file, signal))) as Record<
              string,
              string
            >;
            await uploadAll(
              Object.entries(clips).map(([path, body]) => [`${path}.mp3`, () => fromBase64(body)]),
              signal,
              tell,
            );
          },
        );
      }
      await upload("ready.mp3", new TextEncoder().encode(String(index.clips)));
      setFinished(true);
    } catch (cause) {
      if (!signal.aborted)
        setError(cause instanceof Error ? cause.message : "صار خطأ. جرّب كمان مرة.");
    } finally {
      stop.current = null;
      setProgress(null);
    }
  }

  const percent = Math.round((progress?.share ?? 0) * 100);
  return (
    <div className="edith-premium min-h-screen bg-white text-[var(--pp-ink)]">
      <SiteHeader />
      <main dir="rtl" lang="ar" className="mx-auto max-w-2xl px-4 py-12">
        <Link to="/admin" className="text-sm text-[var(--pp-muted)] underline underline-offset-4">
          رجوع للإدارة
        </Link>
        <h1 className="mt-4 text-3xl font-bold">صوت الشادوينق و«كرر»</h1>
        {loading ? null : !isAdmin ? (
          <p className="mt-4">هاي الصفحة للأدمن بس.</p>
        ) : (
          <>
            <p className="mt-3 leading-relaxed text-[var(--pp-muted)]">
              كبسة وحدة بتنقل الصوت المجاني لمخزن موقعك: صوت Thorsten اللي بيقدر يحكي أي كرت،
              والكلمات والجمل المسجّلة جاهزة. بتعملها مرة وحدة. خلّي الصفحة مفتوحة لحد ما تخلص، وإذا
              وقفت بتكمّل من نفس المكان.
            </p>
            <p className="mt-4 font-semibold" role="status">
              {there === null
                ? "بنتأكد من الموقع…"
                : there
                  ? "الصوت موجود على الموقع وشغّال."
                  : "الصوت لسا مش على الموقع."}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="rita-btn rita-btn-primary"
                disabled={working}
                onClick={() => void copy()}
              >
                {working ? (
                  <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                ) : (
                  <AudioLines size={17} aria-hidden="true" />
                )}
                {working ? `عم ننقل الصوت… ${percent}%` : "انقل الصوت للموقع"}
              </button>
              {working && (
                <button
                  type="button"
                  className="rita-btn rita-btn-quiet"
                  onClick={() => stop.current?.abort()}
                >
                  <X size={17} aria-hidden="true" /> وقّف
                </button>
              )}
            </div>
            {progress && (
              <div className="mt-5">
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  aria-label="نقل الصوت"
                  className="h-2 overflow-hidden rounded-full bg-[var(--pp-grey)]"
                >
                  <div className="h-full bg-[var(--pp-ink)]" style={{ width: `${percent}%` }} />
                </div>
                <p className="mt-2 text-sm text-[var(--pp-muted)]">{progress.step}</p>
              </div>
            )}
            {finished && !working && !error && (
              <p className="mt-5">خلص النقل. الشادوينق و«كرر» صاروا يحكوا بالصوت الجديد.</p>
            )}
            {error && (
              <p className="mt-5" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
