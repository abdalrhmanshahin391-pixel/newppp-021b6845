// The library's enchanted night (Dec 2026, owner's request: a painted, mysterious, magical story
// look, no cream). A library castle on a hill with a book for a roof and a lantern in its spire, a
// pale moon behind drifting cloud, a misty lake, paper lanterns rising, books flying like birds,
// and Emith on a rock under an old tree, reading a book whose letters float up into the night.
// Every picture is a still SVG in public/media/library, painted once by the browser; only opacity
// and transform move, so the page stays light on a phone. With reduced motion nothing moves.
import "./library-night.css";

const media = "/media/library";

// Letters of the site's languages that rise out of Emith's book.
const LETTERS = ["a", "ß", "ع", "ü", "Z", "ق"];

/** The backdrop of the library's hero, passed to PageHero as `art`. */
export function LibraryNight() {
  return (
    <div className="ln-night" aria-hidden="true">
      <i className="ln-stars is-a" />
      <i className="ln-stars is-b" />
      <i className="ln-stars is-c" />
      <i className="ln-halo" />
      <img className="ln-moon" src={`${media}/night-moon.svg`} alt="" decoding="async" />
      <i className="ln-cloud is-a" />
      <i className="ln-cloud is-b" />
      <i className="ln-cloud is-c" />
      <img className="ln-ridge" src={`${media}/night-ridge.svg`} alt="" decoding="async" />
      <div className="ln-lake">
        <img className="ln-mirror" src={`${media}/night-castle.svg`} alt="" decoding="async" />
        <i className="ln-ripple" />
      </div>
      <div className="ln-castle">
        <img src={`${media}/night-castle.svg`} alt="" decoding="async" />
        <i className="ln-beacon" />
        <i className="ln-hall" />
      </div>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className={`ln-skylamp is-${n}`}>
          <img src={`${media}/sky-lantern.svg`} alt="" decoding="async" />
        </span>
      ))}
      {[1, 2, 3].map((n) => (
        <span key={n} className={`ln-book is-${n}`}>
          <span className="ln-wings">
            <img src={`${media}/flying-book.svg`} alt="" decoding="async" />
          </span>
        </span>
      ))}
      <i className="ln-mist" />
      <div className="ln-perch">
        <img className="ln-ledge" src={`${media}/night-ledge.svg`} alt="" decoding="async" />
        <i className="ln-lamp" />
        <i className="ln-read-glow" />
        <img className="ln-emith" src={`${media}/emith-reader.svg`} alt="" decoding="async" />
        <span className="ln-letters">
          {LETTERS.map((letter, i) => (
            <b key={i} className={`is-${i + 1}`}>
              {letter}
            </b>
          ))}
        </span>
      </div>
      <i className="ln-motes" />
      <img className="ln-reeds" src={`${media}/night-reeds.svg`} alt="" decoding="async" />
      <i className="ln-grain" />
      <i className="ln-fade" />
    </div>
  );
}

/** The stars and the thin gilt frame inside the book-of-the-week card. */
export function LibraryCardSky() {
  return (
    <>
      <i className="ln-card-stars" aria-hidden="true" />
      <i className="ln-frame" aria-hidden="true" />
    </>
  );
}
