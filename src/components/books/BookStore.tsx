// «Uzywa books»: the library's section for the books Uzywa wrote itself, sold one by one (Dec
// 2026, the owner's request). Each stands as a real cloth-bound book in a light of its own colour,
// with its name, what it is, and one button: buy it, or open it when it is bought or not locked
// yet. The covers have no words, so the names are here. Styles in book-store.css.
import type { CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, ShoppingBag } from "lucide-react";
import type { Book } from "@/lib/books";
import { offerPrice, offerState, type BookOffer } from "@/lib/book-store";
import { BookObject, UzyraIcon } from "./BookObject";
import "./book-store.css";

export const BOOK_STORE_ID = "uzywa-books";

/** The light behind each book: its cloth's colour (blue for a book without one of our covers). */
const LIGHT: Record<string, string> = {
  "/book-covers/de-woerter-alltag.webp": "#1d8a7f",
  "/book-covers/de-woerter-arbeit.webp": "#3463c4",
  "/book-covers/de-woerter-kennenlernen.webp": "#b5315f",
};

export function BookStore({
  ui,
  items,
  isAdmin,
  onOpen,
}: {
  ui: "en" | "ar";
  items: { offer: BookOffer; book: Book }[];
  isAdmin: boolean;
  onOpen: (book: Book) => void;
}) {
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  const navigate = useNavigate();
  const Forward = ui === "ar" ? ArrowLeft : ArrowRight;
  const sold = items.some(({ offer }) => offer.locked);
  return (
    <section id={BOOK_STORE_ID} className="bs" aria-labelledby="bs-title">
      <header className="bs-head">
        <span className="bs-mark" aria-hidden="true">
          <UzyraIcon size={22} />
        </span>
        <div>
          <h2 id="bs-title" className="bs-title">
            {t("Uzywa books", "كتب يوزيوا")}
          </h2>
          <p className="bs-lead">
            {sold
              ? t(
                  "Written by us, only here. Buy one once and it stays yours.",
                  "كتبناها إحنا وموجودة هون بس. بتشتري الكتاب مرة وحدة وبيضل إلك.",
                )
              : t("Written by us, only here.", "كتبناها إحنا، وموجودة هون بس.")}
          </p>
        </div>
      </header>
      <ul className="bs-list" data-count={Math.min(items.length, 3)}>
        {items.map(({ offer, book }) => {
          const state = offerState(offer, isAdmin);
          const light = LIGHT[book.cover_path ?? ""] ?? "#3c82f6";
          return (
            <li key={offer.slug} className="bs-card" style={{ "--light": light } as CSSProperties}>
              <button
                type="button"
                className="bs-book"
                onClick={() => onOpen(book)}
                aria-label={book.title}
              >
                <BookObject book={book} size="lg" showLevel={false} />
              </button>
              <div className="bs-body">
                <h3 className="bs-name" dir="auto">
                  {book.title}
                </h3>
                {book.alt_title && (
                  <p className="bs-alt" dir="auto">
                    {book.alt_title}
                  </p>
                )}
                <p className="bs-facts">
                  <span>{book.level}</span>
                  {book.pages && (
                    <span>
                      {book.pages} {t("pages", "صفحة")}
                    </span>
                  )}
                </p>
                <div className="bs-act">
                  {state === "buy" ? (
                    <>
                      <span className="bs-price">{offerPrice(offer)}</span>
                      <button
                        type="button"
                        className="bk-btn is-primary"
                        onClick={() =>
                          void navigate({ to: "/checkout", search: { book: offer.slug } as never })
                        }
                      >
                        <ShoppingBag size={17} aria-hidden="true" />
                        {t("Buy the book", "اشتري الكتاب")}
                      </button>
                    </>
                  ) : (
                    <>
                      {state === "yours" && (
                        <span className="bs-yours">
                          <Check size={16} aria-hidden="true" />
                          {t("Yours", "إلك")}
                        </span>
                      )}
                      <button
                        type="button"
                        className="bk-btn is-primary"
                        onClick={() => onOpen(book)}
                      >
                        {t("Open the book", "افتح الكتاب")}
                        <Forward size={17} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
