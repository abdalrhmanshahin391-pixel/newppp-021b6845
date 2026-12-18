import { lazy, Suspense } from "react";
import { ProHeader } from "./ProHeader";
import { UltraHero } from "./UltraHero";

const FeatureVideos = lazy(() =>
  import("./FeatureVideos").then((m) => ({ default: m.FeatureVideos })),
);
const HomeLessons = lazy(() => import("./HomeLessons").then((m) => ({ default: m.HomeLessons })));
const HomeLibrary = lazy(() => import("./HomeLibrary").then((m) => ({ default: m.HomeLibrary })));
const HomeGames = lazy(() => import("./HomeGames").then((m) => ({ default: m.HomeGames })));
const EmithShowcase = lazy(() =>
  import("./EmithShowcase").then((m) => ({ default: m.EmithShowcase })),
);
const IntroCard = lazy(() => import("./IntroCard").then((m) => ({ default: m.IntroCard })));
const UnderTheHood = lazy(() =>
  import("./UnderTheHood").then((m) => ({ default: m.UnderTheHood })),
);

/**
 * Home page, most important first (owner's order, Dec 2026): Uzywa's top, then the owner's two
 * screen recordings (free talk, then flashcards and practice made from it), the lessons (drawn
 * for the home page, at the owner's wish), the library in its own black with the books that are
 * really in it and real screenshots of a book, the games (a real Wordcraft round and the cards of
 * /games), Emith, and last the Uzywa Ultra film with Under the hood. The drawn feature rows
 * (`FeatureExplorer`), the topic stickers and the old light library preview were removed in Dec
 * 2026 because they did not look like the site. (The «Ask Uzywa anything» list, the voice band, the sticker shelf, the
 * questions and the closing invitation were removed in Nov 2026 at the owner's request.)
 */
export function ProHome() {
  return (
    <main
      className="uz-home rita-cream edith-light edith-premium relative min-h-screen overflow-clip bg-black text-white"
      style={{ fontFamily: "var(--font-grotesk)" }}
    >
      <noscript>
        <style>
          {
            ".rita-reveal{opacity:1!important;transform:none!important}.uz-ag-ch{visibility:visible!important}.uz-ag-letter{color:inherit!important}.uz-hl .bk-item,.uz-ls-path li{opacity:1!important;translate:none!important;transform:none!important}"
          }
        </style>
      </noscript>
      <ProHeader tone="light" />

      <UltraHero />

      <Suspense fallback={<div className="min-h-[45vh] bg-white" aria-hidden="true" />}>
        <FeatureVideos />
        <HomeLessons />
        <HomeLibrary />
        <HomeGames />
        <EmithShowcase />
        <IntroCard />
        <UnderTheHood />
      </Suspense>
    </main>
  );
}
