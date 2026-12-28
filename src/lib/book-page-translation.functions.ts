// «ترجم الصفحة»: the page the reader is on, translated whole into the learner's own language. The
// server reads the page's own text (a library book's from book_pages, with the reader's session; a
// private book's, or a library book read straight from its PDF, comes with the request, as for
// «ترجملي»), asks the same model as «ترجملي» for the page as blocks, and counts Emith requests by the
// answer's real tokens (emith-meter.server.ts). A page the server read itself is kept for everyone:
// the next readers get it at once and pay nothing (book-page-shared.ts).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import {
  ALREADY_TEXT,
  pageBlocksProblem,
  pageTextForTranslation,
  pageTranslationProblem,
  pageTranslationPrompt,
  pageTranslationTokens,
  readPageBlocks,
  type PageBlock,
} from "@/lib/book-page-translation";
import { claimSharedPage, readSharedPage } from "@/lib/book-page-shared";
import { LearnerCode } from "@/lib/translate/answer-language";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, pickText as say, type UiLanguage } from "@/lib/ui-language";

const Input = z.object({
  bookId: z.string().uuid(),
  page: z.number().int().min(1).max(5000),
  own: z.boolean().optional(),
  pageText: z.string().max(60000).optional(),
  /** The learner's own language (Settings); older pages do not send it: Arabic. */
  learner: LearnerCode.default("ar"),
});

export type PageTranslationResult =
  /** `shared`: another reader's translation, so it took no requests. */
  { ok: true; blocks: PageBlock[]; shared?: boolean } | { ok: false; message: string };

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
    let bookLanguage = "";
    // The server read the text from the library itself: only such a page is shared.
    let library = false;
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
        context.supabase.from("books").select("language").eq("id", data.bookId).maybeSingle(),
      ]);
      if (error || !book) return unavailable;
      pageText = page ? String(page.text ?? "") : (data.pageText ?? "");
      library = Boolean(page);
      bookLanguage = String(book.language ?? "");
    }
    const text = pageTextForTranslation(pageText);
    const problem = pageTranslationProblem(text, data.learner, bookLanguage);
    if (problem) return { ok: false, message: problem };

    const shelf = {
      rpc: async (name: string, args: Record<string, unknown>) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (supabaseAdmin as any).rpc(name, args);
      },
      lang: data.learner,
      text,
      userId: context.userId,
    };
    const kept = library ? await readSharedPage(shelf) : null;
    if (kept) return { ok: true, blocks: kept, shared: true };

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
    /** One answer of the model: its blocks and what is wrong with them, or why there is none. */
    const ask = async (fetch: typeof globalThis.fetch) => {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          temperature: 0.2,
          // Little thinking: the same translation for about half the tokens (tried on the admin
          // comparison page, Dec 19 2026).
          reasoning_effort: "low",
          max_completion_tokens: pageTranslationTokens(text, data.learner),
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: pageTranslationPrompt(data.learner, text) },
            { role: "user", content: `PAGE TEXT:\n${text}` },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (response.status === 429)
        return {
          refused: say(
            ui,
            "Uzywa is a little busy. Try again in a moment.",
            "يوزيوا مشغولة شوي. جرّب كمان لحظات.",
          ),
        };
      if (!response.ok) return { refused: late(ui) };
      const json = await response.json();
      const choice = json?.choices?.[0];
      const blocks = readPageBlocks(String(choice?.message?.content ?? ""));
      return {
        blocks,
        wrong: pageBlocksProblem(blocks, text, data.learner, choice?.finish_reason),
      };
    };
    return meter.run(
      async (fetch): Promise<PageTranslationResult> => {
        // Another reader may be translating this page right now: theirs is waited for a little.
        const place = library ? await claimSharedPage(shelf) : null;
        if (place && "blocks" in place) return { ok: true, blocks: place.blocks, shared: true };
        let good: PageBlock[] | null = null;
        try {
          const started = Date.now();
          let answer = await ask(fetch);
          // An answer in the wrong language, cut off or half a page is asked for once more, unpaid.
          if (
            data.learner !== "ar" &&
            answer.wrong &&
            answer.wrong !== "copied" &&
            Date.now() - started < 20_000
          ) {
            meter.discardLast();
            answer = await ask(fetch);
          }
          if (answer.refused) return { ok: false, message: answer.refused };
          const blocks = answer.blocks ?? [];
          if (!answer.wrong) good = blocks;
          // A page of the reader's own, given back as it is: it was in their language already.
          if (answer.wrong === "copied" && !bookLanguage)
            return { ok: false, message: ALREADY_TEXT };
          // An Arabic page is shown as it came; in another language only a checked one is.
          if (!blocks.length || (answer.wrong && data.learner !== "ar"))
            return { ok: false, message: late(ui) };
          return { ok: true, blocks };
        } catch {
          return { ok: false, message: late(ui) };
        } finally {
          await place?.keep(good);
        }
      },
      // Another reader's page takes nothing from this one.
      (result) => result.ok && !result.shared,
    );
  });
