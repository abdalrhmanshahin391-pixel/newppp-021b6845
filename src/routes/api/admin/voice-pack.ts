import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { isVoiceFile, VOICE_RELEASE } from "@/lib/shadowing/voice-release";

/**
 * Hands an admin's browser one file of the free voice, as built by the "Shadowing voice" workflow
 * and kept as a release of the site's own public repository. Only the files named by isVoiceFile()
 * and only from that release: GitHub does not let a page read them by itself.
 */
export const Route = createFileRoute("/api/admin/voice-pack")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (token.split(".").length !== 3) return new Response("Unauthorized", { status: 401 });
        const { url, publishableKey } = getSupabasePublicConfig();
        const supabase = createClient(url, publishableKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
        const { data: claims, error } = await supabase.auth.getClaims(token);
        const userId = claims?.claims?.sub;
        if (error || !userId) return new Response("Unauthorized", { status: 401 });
        const { data: admin } = await supabase.rpc("has_role", {
          _user_id: userId,
          _role: "admin",
        });
        if (!admin) return new Response("Admins only", { status: 403 });

        const file = new URL(request.url).searchParams.get("file") ?? "";
        if (!isVoiceFile(file)) return new Response("Unknown file", { status: 400 });
        const upstream = await fetch(`${VOICE_RELEASE}/${file}`, { signal: request.signal });
        if (!upstream.ok) return new Response("Not there yet", { status: 404 });
        return new Response(upstream.body, {
          headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
