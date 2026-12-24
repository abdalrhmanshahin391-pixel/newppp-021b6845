// Probe only (never merged): «Explain it» in the book reader before and after, on the same real
// selections, with the site's own requests. Prints the cases study_helpers_probe.py sends.
import { bookHelperRequest as before } from "../src/lib/book-helper-prompt-before.ts";
import { bookHelperRequest as after } from "../src/lib/book-helper-prompt.ts";
import { bookSelectionKind, pageQuote } from "../src/lib/books-reader.ts";

const LOOKS = `3. Das Aussehen
الشكل والمظهر
كلمات لوصف شكل شخص بلطف.
Wörter الكلمات
das Aussehen المظهر
Das Aussehen ist nicht das Wichtigste.
المظهر ليس أهم شيء.
aussehen (sieht aus) يبدو (في الشكل)
Du siehst heute toll aus!
تبدو رائعا اليوم!
groß / klein طويل / قصير
Er ist ziemlich groß, fast zwei Meter.
هو طويل نوعا ما، حوالي مترين.
schlank نحيف (رشيق)
Sie ist schlank und sportlich.
هي رشيقة ورياضية.
die Haare (Plural) الشعر
Sie hat lange, dunkle Haare.
عندها شعر طويل داكن.
lockig مجعّد
Seine Haare sind kurz und lockig.
شعره قصير ومجعّد.
blond أشقر
Ihr Bruder ist blond.
أخوها أشقر.
der Bart, die Bärte اللحية
Der Bart steht dir gut.
اللحية تليق بك.`;

const cases: unknown[] = [];
const add = (quote: string, language: string, which: ("before" | "after")[]) => {
  const found = pageQuote(quote, LOOKS);
  if (!found) throw new Error(quote);
  const kind = bookSelectionKind(found.quote);
  const context = `From the book «Wörter fürs Kennenlernen und Daten», page 10:\n${found.context}`;
  for (const side of which)
    cases.push({
      id: `${side} ${language} «${found.quote}»`,
      action: "gist",
      kind,
      request: (side === "before" ? before : after)({
        action: "gist",
        language,
        quote: found.quote,
        context,
        kind,
      }),
    });
};
add("Das Aussehen", "en", ["before", "after"]);
add("aussehen (sieht aus)", "en", ["before", "after"]);
add("Er ist ziemlich groß, fast zwei Meter.", "en", ["before", "after"]);
add("aussehen (sieht aus)", "ar", ["after"]);
add("Der Bart steht dir gut.", "ar", ["after"]);
process.stdout.write(JSON.stringify(cases, null, 1));
