// «فهّمني الصفحة»: the page the reader is on, explained simply for a total beginner, with no
// selection (Dec 19 2026). The server reads the page's own text as «ترجم الصفحة» does (a library
// book's from book_pages with the reader's session; a private book's, or a library book read
// straight from its PDF, comes with the request), counts Emith requests by the answer's real
// tokens (emith-meter.server.ts), and answers as a short line and a tidy sheet in Emith's column.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import {
  arabicWords,
  inAnswerLanguage,
  pageExplainProblem,
  pageExplainRequest,
  pageTextForExplain,
} from "@/lib/book-helper-prompt";
import { ExplanationCode, LearnerCode } from "@/lib/translate/answer-language";
import { answerCode, tidyHelperAnswer } from "@/lib/study/study-text-prompt";
import { getRequestHeader } from "@tanstack/react-start/server";
import { languageFromCookie, pickText as say, type UiLanguage } from "@/lib/ui-language";

const Input = z.object({
  bookId: z.string().uuid(),
  page: z.number().int().min(1).max(5000),
  own: z.boolean().optional(),
  pageText: z.string().max(60000).optional(),
  language: ExplanationCode.default("automatic"),
  /** The learner's own language (Settings): what "automatic" means, and theirs to be told in. */
  learner: LearnerCode.default("ar"),
});

export type PageExplainResult = { ok: true; text: string } | { ok: false; message: string };

const late = (ui: UiLanguage) =>
  say(ui, "Uzywa took too long to explain. Try again.", "تأخرت يوزيوا بالشرح. جرّب مرة ثانية.");

export const bookExplainPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<PageExplainResult> => {
    const ui: UiLanguage = languageFromCookie(getRequestHeader("cookie")) ?? "en";
    // Subscribers only (src/lib/service-access.ts).
    await (await import("@/lib/service-access.server")).assertServiceAccess(context);
    const unavailable = {
      ok: false as const,
      message: say(ui, "This page isn't available right now.", "هاي الصفحة مش متاحة هلأ."),
    };
    let pageText = "";
    let title = "";
    if (data.own) {
      // Row level security returns the book only to its owner.
      const { data: mine } = await context.supabase
        .from("user_books")
        .select("title, page_count, status")
        .eq("id", data.bookId)
        .maybeSingle();
      if (!mine || mine.status !== "ready") return unavailable;
      if (mine.page_count && data.page > Number(mine.page_count)) return unavailable;
      pageText = data.pageText ?? "";
      title = String(mine.title ?? "");
    } else {
      const [{ data: page, error }, { data: book }] = await Promise.all([
        context.supabase
          .from("book_pages")
          .select("text")
          .eq("book_id", data.bookId)
          .eq("page", data.page)
          .maybeSingle(),
        context.supabase.from("books").select("title").eq("id", data.bookId).maybeSingle(),
      ]);
      if (error || !book) return unavailable;
      pageText = page ? String(page.text ?? "") : (data.pageText ?? "");
      title = String(book.title ?? "");
    }
    const text = pageTextForExplain(pageText);
    const problem = pageExplainProblem(text, data.learner);
    if (problem) return { ok: false, message: problem };
    const language = answerCode(data.language, data.learner);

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
    const meter = await startEmithMeter(context, "page_explain");
    if (!meter.ok) return { ok: false, message: meter.message };
    return meter.run(async (fetch): Promise<PageExplainResult> => {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(pageExplainRequest({ language, title, page: data.page, text })),
          signal: AbortSignal.timeout(30_000),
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
        const answer = inAnswerLanguage(
          String(json?.choices?.[0]?.message?.content ?? "").trim(),
          language,
        );
        if (!answer) return { ok: false, message: late(ui) };
        return {
          ok: true,
          text: tidyHelperAnswer("gist", answer, !arabicWords(language)).slice(0, 5000),
        };
      } catch {
        return { ok: false, message: late(ui) };
      }
    });
  });
