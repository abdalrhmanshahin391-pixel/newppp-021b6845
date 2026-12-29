import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSeenTranslation } from "@/hooks/useSiteTranslation";
import { partsOf } from "@/lib/translate/units";
import { arrived, stillWaiting, textShown, waitedFor, type Seen, type Wanted } from "./seen-texts";

/** How long a question waits for its translation before it shows in English. */
export const QUESTION_MS = 6_000;
/** An explanation is waited for a moment only; it changes to the learner's language when it comes. */
export const EXPLANATION_MS = 1_200;
/** The most texts one request takes. */
const ASK_AT_ONCE = 40;

const NOTHING: Seen = {};

/**
 * The texts of an open quiz, or of a lesson's exercises, in the learner's language: `ask` for the
 * ones about to show, `waiting` while they are on their way (draw a skeleton), `say` for the text
 * itself. For an Arabic reader nothing is asked and `say` gives the Arabic.
 */
export function useSeenTexts(kind: "quiz" | "exercises", id: string) {
  const { language, prepare, read } = useSeenTranslation(kind, id);
  const code = language?.code ?? "ar";
  const scope = `${id}|${code}`;
  const [kept, setKept] = useState<{ scope: string; seen: Seen }>({ scope, seen: NOTHING });
  const seen = kept.scope === scope ? kept.seen : NOTHING;
  const asked = useRef({ scope, names: new Set<string>() });
  const now = useRef<string | null>(scope);
  useEffect(() => {
    now.current = scope;
    return () => {
      now.current = null;
    };
  }, [scope]);

  /** `hold`: once shown in English a text stays so, as the learner may be answering it. */
  const ask = useCallback(
    async (list: readonly Wanted[], patience: number, hold: boolean): Promise<void> => {
      if (asked.current.scope !== scope) asked.current = { scope, names: new Set() };
      const { names } = asked.current;
      const fresh = list.filter((text) => !names.has(text.id) && Boolean(names.add(text.id)));
      if (!fresh.length) return;
      const change = (to: (seen: Seen) => Seen) => {
        if (now.current !== scope) return;
        setKept((old) => ({ scope, seen: to(old.scope === scope ? old.seen : NOTHING) }));
      };
      const timer = setTimeout(() => change((old) => waitedFor(old, fresh)), patience);
      await Promise.all(
        partsOf(fresh, ASK_AT_ONCE).map(async (part) => {
          const texts = await read(part.map((text) => text.ask));
          change((old) => arrived(old, part, texts, hold));
        }),
      );
      clearTimeout(timer);
    },
    [read, scope],
  );

  return useMemo(
    () => ({
      code,
      seen,
      prepare,
      ask,
      waiting: (list: readonly Wanted[]) => stillWaiting(seen, list),
      say: (ar: string | null | undefined, en?: string | null, about?: string) =>
        textShown(seen, code, ar, en, about),
    }),
    [ask, code, prepare, seen],
  );
}

export type SeenTexts = ReturnType<typeof useSeenTexts>;
