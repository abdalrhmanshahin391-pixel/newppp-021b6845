import type { ComponentType } from "react";
import { Link } from "@tanstack/react-router";
import { Gamepad2 } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { PairsCardArt, RepeatCardArt, WordcraftCardArt } from "@/components/learn/PlayCardArt";
import "./home-games.css";

type Lang = "ar" | "en";
type Text = Record<Lang, string>;

type Game = {
  key: string;
  to: string;
  tone: "blue" | "violet" | "teal";
  Art: ComponentType;
  name: Text;
  line: Text;
};

/** The games as the games page (/games) shows them: the same cards, words and drawings. */
const GAMES: Game[] = [
  {
    key: "wordcraft",
    to: "/wordcraft",
    tone: "violet",
    Art: WordcraftCardArt,
    name: { en: "Wordcraft", ar: "Wordcraft" },
    line: {
      en: "Find the words hidden in the letters, and learn what they mean.",
      ar: "لاقي الكلمات المخبّاية بين الحروف وتعلّم معانيها.",
    },
  },
  {
    key: "pairs",
    to: "/study/pairs",
    tone: "blue",
    Art: PairsCardArt,
    name: { en: "Pairs", ar: "اقرن" },
    line: {
      en: "Match your flashcards' fronts and backs against the clock.",
      ar: "اقرن وجه بطاقاتك مع ظهرها قبل ما يخلص الوقت.",
    },
  },
  {
    key: "repeat",
    to: "/repeat",
    tone: "teal",
    Art: RepeatCardArt,
    name: { en: "Repeat", ar: "كرر" },
    line: {
      en: "Uzywa says a sentence, you say it back. Every word you get right turns black.",
      ar: "يوزيوا بتحكي جملة وإنت بتكررها. كل كلمة بتلفظها صح بتصير سودا.",
    },
  },
];

/**
 * «Play with words» on the home page: a real screenshot of a Wordcraft round (German words, their
 * meanings in Arabic), then the three games as the real cards of /games.
 */
export function HomeGames() {
  const lang = useUiLanguage();
  const ar = lang === "ar";
  return (
    <section className="uz-hg" dir={ar ? "rtl" : "ltr"} lang={lang} aria-labelledby="uz-hg-title">
      <div className="uz-hg-wrap">
        <header className="uz-hg-head">
          <p className="uz-hg-kicker">
            <Gamepad2 size={16} strokeWidth={2.2} aria-hidden="true" />
            {ar ? "الألعاب" : "Games"}
          </p>
          <h2 id="uz-hg-title" className="uz-hg-title">
            {ar ? "العب بالكلمات." : "Play with words."}
          </h2>
          <p className="uz-hg-lead">
            {ar
              ? "ألعاب قصيرة بتعلّمك كلمات جديدة وإنت بتلعب، بالكلمات اللي بتتعلمها."
              : "Short games that teach you new words while you play, with the words you are learning."}
          </p>
        </header>
        <figure className="uz-hg-shot">
          <img
            src="/home/services/wordcraft.webp"
            alt={
              ar
                ? "جولة Wordcraft: شبكة حروف، وكلمات ألمانية لازم تلاقيها ومعانيها بالعربي"
                : "A Wordcraft round: a grid of letters, and German words to find with their meanings in Arabic"
            }
            width={1080}
            height={570}
            loading="lazy"
            decoding="async"
          />
        </figure>
        <ul className="uz-hg-list">
          {GAMES.map((game) => (
            <li key={game.key}>
              <Link to={game.to} data-game={game.key} data-tone={game.tone} className="uz-play">
                <h3 className="uz-play-title">{game.name[lang]}</h3>
                <span className="uz-play-line">{game.line[lang]}</span>
                <span className="uz-play-art" aria-hidden="true">
                  <game.Art />
                </span>
                <span className="uz-play-btn">{ar ? "العب" : "Play"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
