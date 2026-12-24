import { Link } from "@tanstack/react-router";
import { BookObject, UzyraIcon } from "@/components/books/BookObject";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import type { BookLevel } from "@/lib/books";
import { useShown } from "./ag-hooks";
import { EmithLibraryFilm } from "./EmithLibraryFilm";
import "@/components/books/library-dark.css";
import "@/components/books/library-look.css";
import "./home-library.css";

type Lang = "ar" | "en";
type Text = Record<Lang, string>;
type ShelfBook = { title: string; author: string; level: BookLevel; cover: string };

const WIKIBOOKS = "Wikibooks";
const med = (title: string, level: BookLevel, file: string): ShelfBook => ({
  title,
  author: WIKIBOOKS,
  level,
  cover: `de-med-${file}`,
});

/**
 * Books that are in the library today, with the covers the library itself shows
 * (public/book-covers), in the three groups a new visitor cares about. Fixed here so the home page
 * does not wait on the catalogue; the shelves link to /books for the live list.
 */
const SHELVES: {
  key: string;
  title: Text;
  /** Where the books come from and what they are for, when a visitor should know it. */
  note?: Text;
  books: ShelfBook[];
}[] = [
  {
    key: "stories",
    title: { en: "Stories in German, written by Uzywa", ar: "قصص بالألماني من يوزيوا" },
    books: [
      {
        title: "Der verlorene Schlüssel",
        author: "Uzywa",
        level: "A1",
        cover: "de-der-verlorene-schluessel",
      },
      {
        title: "Mein neues Leben in Berlin",
        author: "Uzywa",
        level: "A1",
        cover: "de-mein-neues-leben-in-berlin",
      },
      {
        title: "Das Café an der Ecke",
        author: "Uzywa",
        level: "A1",
        cover: "de-das-cafe-an-der-ecke",
      },
      {
        title: "Lara und der Drache",
        author: "Uzywa",
        level: "A2",
        cover: "de-lara-und-der-drache",
      },
      {
        title: "Der Roboter, der träumen wollte",
        author: "Uzywa",
        level: "A2",
        cover: "de-der-roboter-der-traeumen-wollte",
      },
      {
        title: "Das Geheimnis im Zug",
        author: "Uzywa",
        level: "A2",
        cover: "de-das-geheimnis-im-zug",
      },
      { title: "Briefe aus Wien", author: "Uzywa", level: "A2", cover: "de-briefe-aus-wien" },
      { title: "Das Haus am See", author: "Uzywa", level: "B1", cover: "de-das-haus-am-see" },
      { title: "Mord im Museum", author: "Uzywa", level: "B1", cover: "de-mord-im-museum" },
      {
        title: "Der Schatz der Hanse",
        author: "Uzywa",
        level: "B1",
        cover: "de-der-schatz-der-hanse",
      },
    ],
  },
  {
    key: "medical",
    title: { en: "German medical books", ar: "كتب طب بالألماني" },
    note: {
      en: "Free-licence books from German Wikibooks (CC BY-SA 4.0), here for practising medical German. Not medical advice.",
      ar: "كتب من ويكي بوكس الألماني برخصة مفتوحة (CC BY-SA 4.0)، للتدرّب على الألماني الطبي بس، ومش نصيحة طبية.",
    },
    books: [
      med("Erste Hilfe", "B2", "erste-hilfe"),
      med("Anamnese und klinische Untersuchung", "B2", "anamnese-und-klinische-untersuchung"),
      med("Histologie", "C1", "histologie"),
      med("Pathologie", "C1", "pathologie"),
      med("Neuroanatomie", "C1", "neuroanatomie"),
      med("Augenheilkunde", "C1", "augenheilkunde"),
      med("Radiologie", "C1", "radiologie"),
      med("Labormedizin", "C1", "labormedizin"),
      med("Wikijunior Medizin", "B1", "wikijunior-medizin"),
    ],
  },
  {
    key: "classics",
    title: { en: "Classics in English", ar: "روايات كلاسيكية بالإنجليزي" },
    books: [
      {
        title: "The Wonderful Wizard of Oz",
        author: "L. Frank Baum",
        level: "B1",
        cover: "the-wonderful-wizard-of-oz",
      },
      {
        title: "The Adventures of Sherlock Holmes",
        author: "Arthur Conan Doyle",
        level: "B2",
        cover: "the-adventures-of-sherlock-holmes",
      },
      {
        title: "Treasure Island",
        author: "Robert Louis Stevenson",
        level: "B2",
        cover: "treasure-island",
      },
      {
        title: "The Great Gatsby",
        author: "F. Scott Fitzgerald",
        level: "B2",
        cover: "the-great-gatsby",
      },
      {
        title: "Alice's Adventures in Wonderland",
        author: "Lewis Carroll",
        level: "B2",
        cover: "alices-adventures-in-wonderland",
      },
      {
        title: "Pride and Prejudice",
        author: "Jane Austen",
        level: "C1",
        cover: "pride-and-prejudice",
      },
      { title: "Dracula", author: "Bram Stoker", level: "C1", cover: "dracula" },
      { title: "Frankenstein", author: "Mary Shelley", level: "C1", cover: "frankenstein" },
    ],
  },
];

/**
 * The home page's library, in the library's own look (Dec 2026): the black of /books, Emith on
 * her pile of books, its heading, and shelves of the books that are really there, German stories
 * by Uzywa and German medical books first. Under them, real screenshots of a book's page and of a
 * book open in the reader with Uzywa beside it.
 */
export function HomeLibrary() {
  const lang = useUiLanguage();
  const ar = lang === "ar";
  const t = (en: string, arText: string) => (ar ? arText : en);
  const { ref, shown } = useShown<HTMLDivElement>(0.4);
  return (
    <section className="uz-hl" dir={ar ? "rtl" : "ltr"} lang={lang} aria-labelledby="uz-hl-title">
      <div className="uz-hl-card lb lb-dark">
        <header className="uz-hl-head">
          <EmithLibraryFilm />
          <p className="uz-hl-kicker">
            <UzyraIcon size={14} />
            {t("Library", "المكتبة")}
          </p>
          <h2 id="uz-hl-title" className="uz-hl-title">
            {t("Read real books at your level.", "اقرأ كتب حقيقية بمستواك.")}
          </h2>
          <p className="uz-hl-lead">
            {t(
              "Chosen books, sorted by subject and level, in German and English, from A1 to C1. Open one and read it at your own pace.",
              "كتب مختارة ومرتّبة حسب الموضوع والمستوى، بالألماني والإنجليزي، من A1 لـ C1. افتح أي كتاب واقرأه على راحتك.",
            )}
          </p>
        </header>

        <div ref={ref} className="uz-hl-shelves" data-shown={shown || undefined}>
          {SHELVES.map((shelf) => (
            <section key={shelf.key} className="bk-shelf" aria-label={shelf.title[lang]}>
              <div className="bk-shelf-head">
                <span className="bk-shelf-icon" aria-hidden="true">
                  <UzyraIcon size={16} />
                </span>
                <h3 className="bk-shelf-title">{shelf.title[lang]}</h3>
                <Link className="bk-shelf-all" to="/books">
                  {t("See all", "عرض الكل")}
                </Link>
              </div>
              <div className="bk-row" role="list">
                {shelf.books.map((book, n) => (
                  <Link
                    key={book.cover}
                    to="/books"
                    role="listitem"
                    className="bk-item"
                    style={{ ["--n" as string]: n }}
                  >
                    <BookObject
                      book={{
                        title: book.title,
                        author: book.author,
                        level: book.level,
                        cover_url: `/book-covers/${book.cover}.webp`,
                      }}
                    />
                    <span className="bk-item-title" dir="auto">
                      {book.title}
                    </span>
                    <span className="bk-item-author" dir="auto">
                      {book.author}
                    </span>
                  </Link>
                ))}
              </div>
              <div className="bk-board" aria-hidden="true" />
              {shelf.note && <p className="uz-hl-note">{shelf.note[lang]}</p>}
            </section>
          ))}
        </div>

        <div className="uz-hl-study">
          <figure className="uz-hl-fig uz-hl-fig-sheet">
            <div className="uz-hl-shot">
              <img
                src="/home/services/book-sheet.webp"
                alt={t(
                  "A book's page in the library: its cover, level, length and what it is about",
                  "صفحة كتاب بالمكتبة: غلافه ومستواه وطوله وعن شو بيحكي",
                )}
                width={759}
                height={620}
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption className="uz-hl-caption">
              <strong>{t("Know the book before you open it.", "اعرف الكتاب قبل ما تفتحه.")}</strong>{" "}
              {t(
                "Its level, how long it takes and what it is about, explained in Arabic.",
                "مستواه، قديش بياخد وقت، وعن شو بيحكي، مشروح بالعربي.",
              )}
            </figcaption>
          </figure>
          <figure className="uz-hl-fig uz-hl-fig-reader">
            <div className="uz-hl-shot">
              <img
                src="/home/services/book-reader.webp"
                alt={t(
                  "Reading a German story with Uzywa beside the page",
                  "قراءة قصة بالألماني ويوزيوا جنب الصفحة",
                )}
                width={1262}
                height={884}
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption className="uz-hl-caption">
              <strong>{t("Read with Uzywa beside the page.", "اقرأ ويوزيوا جنب الصفحة.")}</strong>{" "}
              {t(
                "Select a word or a line, and ask her to explain it, give its meaning and pronunciation, or make flashcards from it. Or translate the whole page.",
                "حدّد كلمة أو سطر، واطلب منها تشرحه، أو تعطيك معناه ونطقه، أو تعمل منه بطاقات. أو ترجم الصفحة كلها.",
              )}
            </figcaption>
          </figure>
        </div>

        <div className="uz-hl-action">
          <Link to="/books" className="uz-hl-cta">
            {t("Open the library", "افتح المكتبة")}
          </Link>
        </div>
      </div>
    </section>
  );
}
