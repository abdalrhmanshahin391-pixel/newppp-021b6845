import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useLearnerLanguage } from "@/hooks/useLearnerLanguage";
import { translatedLanguage } from "@/lib/translate/languages";
import { translateSite, type TranslateInput } from "@/lib/translate/translate.functions";
import { filledWith, type Visit } from "@/lib/translate/units";

type Kind = TranslateInput["kind"];
/** How long something waits for its translation before it shows in English. */
export const PATIENCE_MS = 9_000;

/**
 * What the learner has open, in their own language. `visit` gives the text to show for an Arabic
 * one (units.ts): its translation, else the lesson's English, else as written. While `waiting`,
 * draw the place as loading: the first group is on its way (about a second the first time, at once
 * after that). Call `more()` when the learner reaches the third word, question or slide.
 *
 * For an Arabic reader nothing is asked and `visit` is null: show the lesson as it is.
 */
export function useSiteTranslation(
  kind: Kind,
  ids: string | readonly string[],
  options: { enabled?: boolean; preview?: boolean } = {},
) {
  const { code } = useLearnerLanguage();
  const language = translatedLanguage(code);
  const list = typeof ids === "string" ? [ids] : [...ids];
  const names = list.join(",");
  const translate = useServerFn(translateSite);
  const enabled = Boolean(language) && list.length > 0 && options.enabled !== false;
  const [rest, setRest] = useState(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setRest(false);
    setLate(false);
  }, [names, code]);

  const ask = (step: TranslateInput["step"]) => () =>
    translate({ data: { kind, ids: list, lang: code, step, preview: options.preview } });
  const shared = { staleTime: Infinity, refetchOnWindowFocus: false, retry: 1 } as const;
  const first = useQuery({
    queryKey: ["site-translation", kind, names, code, "first"],
    enabled,
    queryFn: ask("first"),
    ...shared,
  });
  const second = useQuery({
    queryKey: ["site-translation", kind, names, code, "rest"],
    enabled: enabled && rest && !first.isPending,
    queryFn: ask("rest"),
    ...shared,
  });

  const waiting = enabled && first.isPending && !late;
  useEffect(() => {
    if (!enabled || !first.isPending) return;
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [enabled, first.isPending, names, code]);

  const visit = useMemo<Visit | null>(
    () =>
      language
        ? filledWith(
            new Map([
              ...Object.entries(first.data?.texts ?? {}),
              ...Object.entries(second.data?.texts ?? {}),
            ]),
          )
        : null,
    [language, first.data, second.data],
  );
  const more = useCallback(() => setRest(true), []);
  return {
    language,
    visit,
    waiting,
    /** The rest was asked for and is not here yet. */
    waitingMore: enabled && rest && second.isPending,
    more,
  };
}

/**
 * The translation of texts that come one by one (a quiz's explanation, an exercise's hint): shown
 * as they are for an Arabic reader. `prepare` has the group translated before it is needed.
 */
export function useSeenTranslation(kind: "quiz" | "exercises", id: string) {
  const { code } = useLearnerLanguage();
  const language = translatedLanguage(code);
  const translate = useServerFn(translateSite);
  const client = useQueryClient();
  const asked = useRef(new Set<string>());
  const prepare = useCallback(
    (step: TranslateInput["step"]) => {
      const name = `${id}|${code}|${step}`;
      if (!language || !id || asked.current.has(name)) return;
      asked.current.add(name);
      void translate({ data: { kind, ids: [id], lang: code, step } }).catch(() =>
        asked.current.delete(name),
      );
    },
    [translate, kind, id, code, language],
  );
  /** The texts' translations by their Arabic; a text without one is missing from the answer. */
  const read = useCallback(
    async (texts: readonly string[]): Promise<Record<string, string>> => {
      if (!language || !id || !texts.length) return {};
      try {
        const done = await client.fetchQuery({
          queryKey: ["site-translation", kind, id, code, "seen", ...texts],
          queryFn: () =>
            translate({ data: { kind, ids: [id], lang: code, step: "rest", seen: [...texts] } }),
          staleTime: Infinity,
        });
        return done.texts;
      } catch {
        return {};
      }
    },
    [translate, client, kind, id, code, language],
  );
  return { language, prepare, read };
}
