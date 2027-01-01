import { useEffect } from "react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import type { Outcome } from "@/lib/shadowing/progress";
import { hasName, soundName, soundTip } from "@/lib/shadowing/tips";
import { PageLines, Spread, type Light } from "./Pages";
import { clock, type ShadowResult } from "./ShadowSession";

const LIGHTS: Record<Outcome, Light> = {
  right: "lit",
  mine: "lit",
  later: "amber",
  wrong: "amber",
  unheard: "dim",
};

/** The end of a session: the same page again, with every line the learner lit, one after another. */
export function End({
  lang,
  results,
  seconds,
  onAgain,
  next,
  home,
  onHome,
}: {
  lang: "en" | "ar";
  results: ShadowResult[];
  seconds: number;
  onAgain: (items: ShadowItem[]) => void;
  /** The pick's next session, when this was one of several. */
  next: { name: string; go: () => void } | null;
  home: string;
  onHome: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);
  const right = results.filter((r) => r.outcome === "right").length;
  const back = results.filter((r) => r.outcome !== "right");
  const hard = back.filter((r) => r.outcome !== "mine");
  const sounds = new Map<string, number>();
  for (const { sound } of results) if (sound) sounds.set(sound, (sounds.get(sound) ?? 0) + 1);
  const top = [...sounds.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const said = results.find((r) => r.sound === top)?.item.lang;
  const tip = top && said ? soundTip(top, said) : null;
  const when: Record<Outcome, string> = {
    right: "",
    later: t("Tomorrow", "بكرا"),
    mine: t("We check tomorrow", "بنتأكد بكرا"),
    wrong: t("Next session", "الجلسة الجاي"),
    unheard: t("Not heard", "ما انسمعت"),
  };
  // What comes back is read first, then the rest of the page.
  const lines = [...back, ...results.filter((r) => r.outcome === "right")];
  return (
    <Spread
      words={
        <div className="sh-end">
          <h1>
            <bdi dir="ltr">
              {right}
              <span>/{results.length}</span>
            </bdi>
          </h1>
          <p className="sh-lead">
            {right === results.length
              ? t("All of them right the first time.", "كلهم صح من أول مرة.")
              : t("right the first time.", "صح من أول مرة.")}{" "}
            {back.length
              ? t(
                  `${back.length} will come back to you.`,
                  back.length === 1 ? "كرت واحد بيرجعلك." : `${back.length} بيرجعولك.`,
                )
              : t("Nothing comes back before tomorrow.", "ولا كرت بيرجع قبل بكرا.")}{" "}
            <bdi dir="ltr">{clock(seconds)}</bdi>
          </p>
          {top && tip && (
            <div className="sh-sound">
              <strong dir="ltr" data-long={hasName(top) || undefined}>
                {t(soundName(top).en, soundName(top).ar)}
              </strong>
              <p>
                <b>{t("The sound to work on.", "الصوت اللي بدك تشتغل عليه.")}</b>{" "}
                {t(tip.en, tip.ar)}
              </p>
            </div>
          )}
          <div className="sh-do">
            {next && (
              <button type="button" className="sh-go" onClick={next.go}>
                {next.name}
              </button>
            )}
            {hard.length > 0 && (
              <button
                type="button"
                className={next ? "sh-go is-second" : "sh-go"}
                onClick={() => onAgain(hard.map((r) => r.item))}
              >
                {t("Do the hard ones again", "عيد الصعبة هلأ")}
              </button>
            )}
            {!next && !hard.length && (
              <button type="button" className="sh-go" onClick={onHome}>
                {home}
              </button>
            )}
          </div>
          {(next || hard.length > 0) && (
            <p className="sh-more">
              <button type="button" className="sh-link" onClick={onHome}>
                {home}
              </button>
            </p>
          )}
        </div>
      }
      page={
        <div className="sh-strip" data-one>
          <div data-on>
            <div className="sh-page">
              <PageLines
                rising
                lines={lines.map((r) => ({
                  key: r.item.key,
                  text: r.item.text,
                  lang: r.item.lang,
                  light: LIGHTS[r.outcome],
                  note: when[r.outcome],
                }))}
              />
            </div>
          </div>
        </div>
      }
    />
  );
}
