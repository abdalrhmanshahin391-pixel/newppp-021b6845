// The paid side of the library (Dec 2026, the owner's request): the books Uzywa wrote and sells one
// by one stand apart from the regular ones, in a hall of their own. Two buttons at the top of the
// page go between the two (LibraryWays); the paid side (PaidHall) shows each book in a lit, arched
// niche on a stone plinth with its name in gold, and under it what it is, its price and one button:
// buy it, or open it when it is bought or not locked yet. Styles in paid-books.css.
import type { CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  Feather,
  Infinity as Forever,
  ShoppingBag,
  TabletSmartphone,
} from "lucide-react";
import type { Book } from "@/lib/books";
import { offerPrice, offerState, type BookOffer } from "@/lib/book-store";
import { BookObject, UzyraIcon } from "./BookObject";
import "./paid-books.css";

/** The light in each niche: the colour of its book's cloth (gold for any other cover). */
const LIGHT: Record<string, string> = {
  "/book-covers/de-woerter-alltag.webp": "#1d8a7f",
  "/book-covers/de-woerter-arbeit.webp": "#3463c4",
  "/book-covers/de-woerter-kennenlernen.webp": "#b5315f",
};

type Ui = "en" | "ar";

/** The two sides of the library: regular books, and the books sold one by one. */
export function LibraryWays({
  ui,
  paid,
  onRegular,
  onPaid,
}: {
  ui: Ui;
  /** True while the paid side is open. */
  paid: boolean;
  onRegular: () => void;
  onPaid: () => void;
}) {
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  return (
    <div
      className="pw"
      role="group"
      aria-label={t("Regular or paid books", "كتب عادية أو مدفوعة")}
      dir={ui === "ar" ? "rtl" : "ltr"}
      data-paid={paid || undefined}
    >
      <span className="pw-thumb" aria-hidden="true" />
      <button type="button" className="pw-way" aria-pressed={!paid} onClick={onRegular}>
        <b>{t("Regular books", "الكتب العادية")}</b>
        <span>{t("Read with your plan", "بتقرأها مع اشتراكك")}</span>
      </button>
      <button type="button" className="pw-way is-paid" aria-pressed={paid} onClick={onPaid}>
        <b>{t("Paid books", "الكتب المدفوعة")}</b>
        <span>{t("Written by Uzywa", "من كتابة يوزيوا")}</span>
      </button>
    </div>
  );
}

/** A line of gold with Uzywa's mark in a ring, as at the foot of the covers. */
function Ornament() {
  return (
    <span className="pd-orn" aria-hidden="true">
      <i />
      <span>
        <UzyraIcon size={20} />
      </span>
      <i />
    </span>
  );
}

export function PaidHall({
  ui,
  items,
  loading,
  isAdmin,
  onOpen,
  onRegular,
}: {
  ui: Ui;
  items: { offer: BookOffer; book: Book }[];
  loading: boolean;
  isAdmin: boolean;
  /** Opens the book's window. */
  onOpen: (book: Book) => void;
  onRegular: () => void;
}) {
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  const navigate = useNavigate();
  const Forward = ui === "ar" ? ArrowLeft : ArrowRight;
  const sold = items.some(({ offer }) => offer.locked);
  return (
    <main className="pd" dir={ui === "ar" ? "rtl" : "ltr"} aria-busy={loading}>
      <header className="pd-head">
        <Ornament />
        <h1 className="pd-title">{t("Books worth keeping.", "كتب بتستاهل تقتنيها.")}</h1>
        <p className="pd-lead">
          {sold
            ? t(
                "Written by us and found only here. Buy one once and it stays yours.",
                "كتبناها إحنا وما بتلاقيها إلا هون. بتشتري الكتاب مرة وحدة وبيضل إلك.",
              )
            : t("Written by us and found only here.", "كتبناها إحنا، وما بتلاقيها إلا هون.")}
        </p>
      </header>

      {loading ? (
        <div className="pd-bays" data-count={2} aria-hidden="true">
          <div className="pd-bay">
            <div className="pd-niche" />
          </div>
          <div className="pd-bay">
            <div className="pd-niche" />
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="pd-none">
          <p>{t("No paid books right now.", "ما في كتب مدفوعة هلأ.")}</p>
          <button type="button" className="pd-btn is-quiet" onClick={onRegular}>
            {t("See the regular books", "شوف الكتب العادية")}
          </button>
        </div>
      ) : (
        <ul className="pd-bays" data-count={Math.min(items.length, 3)}>
          {items.map(({ offer, book }, i) => {
            const state = offerState(offer, isAdmin);
            return (
              <li
                key={offer.slug}
                className="pd-bay"
                style={
                  {
                    "--cloth": LIGHT[book.cover_path ?? ""] ?? "#a67c3a",
                    "--i": i,
                  } as CSSProperties
                }
              >
                <div className="pd-niche">
                  <span className="pd-beam" aria-hidden="true" />
                  <button
                    type="button"
                    className="pd-book"
                    onClick={() => onOpen(book)}
                    aria-label={book.title}
                  >
                    <BookObject book={book} size="lg" showLevel={false} />
                  </button>
                  <div className="pd-plinth">
                    <h2 className="pd-name" dir="auto">
                      {book.title}
                    </h2>
                  </div>
                </div>
                <div className="pd-info">
                  {book.alt_title && (
                    <p className="pd-alt" dir="auto">
                      {book.alt_title}
                    </p>
                  )}
                  <p className="pd-facts">
                    <span>
                      {t("Level", "مستوى")} {book.level}
                    </span>
                    {book.pages && (
                      <span>
                        {book.pages} {t("pages", "صفحة")}
                      </span>
                    )}
                  </p>
                  {state === "buy" && <p className="pd-price">{offerPrice(offer)}</p>}
                  {state === "yours" && (
                    <p className="pd-yours">
                      <Check size={18} aria-hidden="true" />
                      {t("Yours", "إلك")}
                    </p>
                  )}
                  <div className="pd-act">
                    {state === "buy" ? (
                      <>
                        <button
                          type="button"
                          className="pd-btn"
                          onClick={() =>
                            void navigate({
                              to: "/checkout",
                              search: { book: offer.slug } as never,
                            })
                          }
                        >
                          <ShoppingBag size={18} aria-hidden="true" />
                          {t("Buy the book", "اشتري الكتاب")}
                        </button>
                        <button
                          type="button"
                          className="pd-btn is-quiet"
                          onClick={() => onOpen(book)}
                        >
                          {t("About the book", "عن الكتاب")}
                        </button>
                      </>
                    ) : (
                      <button type="button" className="pd-btn" onClick={() => onOpen(book)}>
                        {t("Open the book", "افتح الكتاب")}
                        <Forward size={18} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && items.length > 0 && (
        <ul className="pd-terms">
          <li>
            <Feather size={22} aria-hidden="true" />
            <b>{t("Written by Uzywa", "من كتابة يوزيوا")}</b>
            <span>{t("You won't find them anywhere else.", "ما بتلاقيها بأي مكان ثاني.")}</span>
          </li>
          <li>
            {sold ? (
              <Forever size={22} aria-hidden="true" />
            ) : (
              <TabletSmartphone size={22} aria-hidden="true" />
            )}
            <b>
              {sold ? t("Buy it once", "بتشتريه مرة وحدة") : t("On every device", "على كل أجهزتك")}
            </b>
            <span>
              {sold
                ? t(
                    "No renewal, and no plan needed to read.",
                    "بدون تجديد، وبتقرأه حتى بدون اشتراك.",
                  )
                : t("Phone, tablet or laptop.", "موبايل، تابلت أو لابتوب.")}
            </span>
          </li>
          <li>
            <BookmarkCheck size={22} aria-hidden="true" />
            <b>{t("Your page is kept", "صفحتك محفوظة")}</b>
            <span>{t("Come back to where you stopped.", "بترجع لنفس المكان اللي وقفت عنده.")}</span>
          </li>
        </ul>
      )}
    </main>
  );
}
