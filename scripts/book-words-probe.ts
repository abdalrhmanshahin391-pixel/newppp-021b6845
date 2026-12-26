// Probe only (never merged): «Explain it» in the books, today's version and the new one, on the
// same real selections, with the site's own requests. ONLY=after leaves today's version out.
import { readFileSync } from "node:fs";
import { bookHelperRequest as before } from "../src/lib/book-helper-prompt-before.ts";
import { bookHelperRequest as after } from "../src/lib/book-helper-prompt.ts";
import { bookSelectionKind, pageQuote } from "../src/lib/books-reader.ts";

const es = readFileSync(
  new URL("../supabase/spanish-books/texts/es-numero-equivocado.md", import.meta.url),
  "utf8",
).split("# Capítulo 3: Pilar")[1];
const PAGES = {
  es: { title: "Número equivocado", text: `Capítulo 3: Pilar${es.slice(0, 1400)}` },
  de: {
    title: "Mein neues Leben",
    text: "Am Morgen ist es kalt. Der Zug kommt heute zehn Minuten später an, und Sara wartet am Bahnhof. Sie freut sich auf ihre Schwester.",
  },
  fr: {
    title: "Une histoire",
    text: "Il pleuvait. Elle n'a jamais dit pourquoi elle était partie. L'homme regardait par la fenêtre.",
  },
};
type Side = "before" | "after";
const only = process.env.ONLY;
const cases: unknown[] = [];
const add = (page: keyof typeof PAGES, selection: string, language: string, sides: Side[]) => {
  const found = pageQuote(selection, PAGES[page].text);
  if (!found) throw new Error(selection);
  const kind = bookSelectionKind(found.quote);
  const context = `From the book «${PAGES[page].title}», page 5:\n${found.context}`;
  for (const side of sides) {
    if (only && side !== only) continue;
    const request = (side === "before" ? before : after)({
      action: "gist", language, quote: found.quote, context, kind,
    });
    cases.push({ id: `${side} ${language} «${found.quote}»`, action: "gist", kind, request });
  }
};
const PHONE = "El teléfono estuvo callado tanto tiempo";
const long = es.slice(es.indexOf("Contó la historia"), es.indexOf("Ella insistió.") + 14);
add("es", PHONE, "en", ["before", "after"]);
add("es", PHONE, "ar", ["after"]);
add("es", "estuvo", "en", ["before", "after"]);
add("de", "Der Zug kommt heute zehn Minuten später an", "en", ["before", "after"]);
add("fr", "Elle n'a jamais dit pourquoi elle était partie.", "ar", ["after"]);
add("es", long, "en", ["before", "after"]);
process.stdout.write(JSON.stringify(cases, null, 1));
