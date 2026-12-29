import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";

/** Transcribes a short German recording so the client can score the pronunciation. */
export const Route = createFileRoute("/api/german/score")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token || token.split(".").length !== 3) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { url, publishableKey } = getSupabasePublicConfig();
        const supabase = createClient(url, publishableKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: claims, error } = await supabase.auth.getClaims(token);
        if (error || !claims?.claims?.sub) return new Response("Unauthorized", { status: 401 });
        // Who may use the services (src/lib/service-access.ts).
        const { learnerClient, serviceRefusal } = await import("@/lib/service-access.server");
        const userId = String(claims.claims.sub);
        const refused = await serviceRefusal(token, userId);
        if (refused) return refused;

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Speech scoring is unavailable", { status: 503 });

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("Invalid request", { status: 400 });
        }
        const audio = form.get("audio");
        if (!(audio instanceof File) || audio.size < 2048) {
          return new Response("That recording was empty — please try again.", { status: 400 });
        }
        if (audio.size > 8 * 1024 * 1024) {
          return new Response("Recording too long", { status: 413 });
        }

        // German by default; the Repeat game sends "en". The file keeps its own extension
        // (Safari records m4a, Chrome webm) so the speech model reads it right.
        const language = form.get("language") === "en" ? "en" : "de";
        const ext = /\.(wav|webm|m4a|mp4|ogg|mp3)$/i.exec(audio.name)?.[1] ?? "wav";
        const upstream = new FormData();
        upstream.append("model", "openai/gpt-4o-transcribe");
        upstream.append("file", audio, `recording.${ext.toLowerCase()}`);
        upstream.append("language", language);

        // Without a plan a recording takes an Emith request (a subscriber: uncounted). Only browsers
        // that cannot hear the learner themselves send one.
        const { startPlanlessMeter } = await import("@/lib/emith-meter.server");
        const meter = await startPlanlessMeter(
          { supabase: await learnerClient(token), userId },
          "speech_check",
        );
        if (!meter.ok)
          return Response.json(
            { ok: false, reason: meter.reason, message: meter.message },
            { status: meter.reason === "unavailable" ? 503 : 429 },
          );

        try {
          const res = await meter.run(
            (ask) =>
              ask("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
                method: "POST",
                headers: { Authorization: `Bearer ${key}` },
                body: upstream,
              }),
            (answer) => answer.ok,
          );
          if (!res.ok) {
            const body = await res.text().catch(() => "");
            console.error("German STT failed", res.status, body.slice(0, 300));
            // The speech service's own error text stays in the log above, never in the browser.
            return new Response("Transcription failed", { status: res.status });
          }
          const json: any = await res.json();
          return Response.json({ text: String(json?.text ?? "") });
        } catch (err) {
          console.error("German STT error", err);
          return new Response("Transcription failed", { status: 500 });
        }
      },
    },
  },
});
