// The library's painted night: a sky of gold stars over a hill, a tree with a lantern on one side and
// a tower of books with a little observatory on the other, a few pages flying between them, and a
// torn paper edge where the page below begins. All of it is still pictures (public/media/library)
// that the browser draws once; only opacity and transform move, so it costs about nothing on a phone.
import "./library-night.css";

const media = "/media/library";

/** The backdrop of the library's hero, passed to PageHero as `art`. */
export function LibraryNight() {
  return (
    <div className="ln-night" aria-hidden="true">
      <i className="ln-cloud is-a" />
      <i className="ln-cloud is-b" />
      <i className="ln-cloud is-c" />
      <i className="ln-stars is-a" />
      <i className="ln-stars is-b" />
      <i className="ln-stars is-c" />
      <img className="ln-moon" src={`${media}/moon.svg`} alt="" decoding="async" />
      <img className="ln-hills" src={`${media}/hills.svg`} alt="" decoding="async" />
      <img className="ln-tree" src={`${media}/tree.svg`} alt="" decoding="async" />
      <i className="ln-flame" />
      <img className="ln-tower" src={`${media}/tower.svg`} alt="" decoding="async" />
      <span className="ln-page is-1">
        <img src={`${media}/page.svg`} alt="" decoding="async" />
      </span>
      <span className="ln-page is-2">
        <img src={`${media}/page.svg`} alt="" decoding="async" />
      </span>
      <span className="ln-page is-3">
        <img src={`${media}/page.svg`} alt="" decoding="async" />
      </span>
      <i className="ln-grain" />
      <img className="ln-deckle" src={`${media}/deckle.svg`} alt="" decoding="async" />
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
