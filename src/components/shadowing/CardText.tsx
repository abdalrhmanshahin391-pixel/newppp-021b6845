import { useEffect } from "react";
import { betweenWords, shownWords } from "@/lib/shadowing/words";
import type { ShadowLang } from "@/lib/shadowing/cards";
import { loadReadings, plainJapanese } from "@/lib/japanese";

/** Japanese and Korean letters are the site's own, and the judge needs how kanji are read. */
const asked = new Set<ShadowLang>();
export function useLettersOf(lang: ShadowLang | null) {
  useEffect(() => {
    if (!lang || asked.has(lang)) return;
    asked.add(lang);
    const again = () => void asked.delete(lang);
    if (lang === "ja") {
      import("@/assets/japanese-fonts.css").catch(again);
      loadReadings().catch(again);
    }
    if (lang === "ko") import("@/assets/korean-fonts.css").catch(again);
  }, [lang]);
}

/** A card's text word by word, each with its look ("on", "near", "miss"); lines break between words. */
export function CardWords({ text, look }: { text: string; look: (n: number) => string }) {
  const words = shownWords(text);
  const between = betweenWords(text);
  return (
    <>
      {words.map((word, n) => (
        <span key={n} data-look={look(n) || undefined}>
          {word}
          {n < words.length - 1 ? between || <wbr /> : ""}
        </span>
      ))}
    </>
  );
}

/** A text where it stands in a list or a label: Japanese without the signs that nobody sees. */
export const plainText = plainJapanese;
