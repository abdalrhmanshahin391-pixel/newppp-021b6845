// «ترجم الصفحة»: the page the reader is on, translated whole into Arabic. The server reads the
// page's own text (a library book's from book_pages, with the reader's session; a private book's,
// or a library book read straight from its PDF, comes with the request, as for «ترجملي»), asks
// the same model as «ترجملي» for the page as blocks, and counts Emith requests by the answer's
// real tokens (emith-meter.server.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import {
  pageTextForTranslation,
  pageTranslationProblem,
  pageTranslationPrompt,
  readArabicBlocks,
  type ArabicBlock,
} from "@/lib/book-page-translation";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, pickText as say, type UiLanguage } from "@/lib/ui-language";

const Input = z.object({
  bookId: z.string().uuid(),
  page: z.number().int().min(1).max(5000),
  own: z.boolean().optional(),
  pageText: z.string().max(60000).optional(),
});

export type PageTranslationResult =
  { ok: true; blocks: ArabicBlock[] } | { ok: false; message: string };

const late = (ui: UiLanguage) =>
  say(ui, "Uzywa took too long to translate. Try again.", "تأخرت يوزيوا بالترجمة. جرّب مرة ثانية.");

export const bookTranslatePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<PageTranslationResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const unavailable = {
      ok: false as const,
      message: say(ui, "This page isn't available right now.", "هاي الصفحة مش متاحة هلأ."),
    };
    let pageText = "";
    if (data.own) {
      // Row level security returns the book only to its owner.
      const { data: mine } = await context.supabase
        .from("user_books")
        .select("page_count, status")
        .eq("id", data.bookId)
        .maybeSingle();
      if (!mine || mine.status !== "ready") return unavailable;
      if (mine.page_count && data.page > Number(mine.page_count)) return unavailable;
      pageText = data.pageText ?? "";
    } else {
      const [{ data: page, error }, { data: book }] = await Promise.all([
        context.supabase
          .from("book_pages")
          .select("text")
          .eq("book_id", data.bookId)
          .eq("page", data.page)
          .maybeSingle(),
        context.supabase.from("books").select("id").eq("id", data.bookId).maybeSingle(),
      ]);
      if (error || !book) return unavailable;
      pageText = page ? String(page.text ?? "") : (data.pageText ?? "");
    }
    const text = pageTextForTranslation(pageText);
    const problem = pageTranslationProblem(text);
    if (problem) return { ok: false, message: problem };

    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key)
      return {
        ok: false,
        message: say(
          ui,
          "Uzywa isn't available right now. Try again in a bit.",
          "يوزيوا مش متاحة هلأ. جرّب كمان شوي.",
        ),
      };
    const { startEmithMeter } = await import("@/lib/emith-meter.server");
    const meter = await startEmithMeter(context, "page_translate");
    if (!meter.ok) return { ok: false, message: meter.message };
    return meter.run(async (fetch): Promise<PageTranslationResult> => {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "openai/gpt-oss-120b",
            temperature: 0.2,
            // Little thinking: the same translation for about half the tokens (tried on the admin
            // comparison page, Dec 19 2026).
            reasoning_effort: "low",
            max_completion_tokens: 6000,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: pageTranslationPrompt() },
              { role: "user", content: `PAGE TEXT:\n${text}` },
            ],
          }),
          signal: AbortSignal.timeout(45_000),
        });
        if (response.status === 429)
          return {
            ok: false,
            message: say(
              ui,
              "Uzywa is a little busy. Try again in a moment.",
              "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
            ),
          };
        if (!response.ok) return { ok: false, message: late(ui) };
        const json = await response.json();
        const blocks = readArabicBlocks(String(json?.choices?.[0]?.message?.content ?? ""));
        if (!blocks.length) return { ok: false, message: late(ui) };
        return { ok: true, blocks };
      } catch {
        return { ok: false, message: late(ui) };
      }
    });
  });
