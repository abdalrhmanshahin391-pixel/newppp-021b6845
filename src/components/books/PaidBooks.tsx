// The books Uzywa wrote and sells one by one, in the library (Dec 2026, the owner's request). They
// have a side of their own, one tap from the regular books (LibraryWays), with the same black page
// and the same rows. What sets them apart is the price: a white paper tag on the book itself
// (PriceTag) and one line under its name saying what buying means (PaidNote). Styles in
// paid-books.css.
import { Check } from "lucide-react";
import { offerPrice, type BookOffer, type OfferState } from "@/lib/book-store";
import "./paid-books.css";

type Ui = "en" | "ar";

/** The two sides of the library: regular books, and the books sold one by one. */
export function LibraryWays({
  ui,
  paid,
  sold,
  onRegular,
  onPaid,
}: {
  ui: Ui;
  /** True while the paid side is open. */
  paid: boolean;
  /** True once a book is really sold (locked, with a price). */
  sold: boolean;
  onRegular: () => void;
  onPaid: () => void;
}) {
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  return (
    <div
      className="pw"
      role="group"
      aria-label={t("Regular or paid books", "كتب عادية أو مدفوعة")}
      data-paid={paid || undefined}
    >
      <span className="pw-thumb" aria-hidden="true" />
      <button type="button" className="pw-way" aria-pressed={!paid} onClick={onRegular}>
        <b>{t("Regular books", "الكتب العادية")}</b>
        <span>{t("Read with your plan", "بتقرأها مع اشتراكك")}</span>
      </button>
      <button type="button" className="pw-way" aria-pressed={paid} onClick={onPaid}>
        <b>{t("Paid books", "الكتب المدفوعة")}</b>
        <span>
          {sold
            ? t("Buy once, keep it", "بتشتري مرة وبيضل إلك")
            : t("Written by Uzywa", "من كتابة يوزيوا")}
        </span>
      </button>
    </div>
  );
}

/**
 * The price on a book that is for sale, as a shop's paper tag; a tick once it is bought. A book
 * that still opens with a plan has no tag, so that no price shows for something not sold yet.
 */
export function PriceTag({ ui, offer, state }: { ui: Ui; offer: BookOffer; state: OfferState }) {
  if (state === "open") return null;
  return (
    <span className="pt" data-state={state}>
      {state === "buy" ? (
        offerPrice(offer)
      ) : (
        <>
          <Check size={14} strokeWidth={3} aria-hidden="true" />
          {ui === "ar" ? "إلك" : "Yours"}
        </>
      )}
    </span>
  );
}

/** Under the book's name: what its price means, or that it opens with a plan for now. */
export function PaidNote({ ui, state }: { ui: Ui; state: OfferState }) {
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  return (
    <span className="pt-note">
      {state === "buy"
        ? t("Pay once, keep it", "بتدفع مرة وبيضل إلك")
        : state === "yours"
          ? t("Open it any time", "افتحه أي وقت")
          : t("Opens with your plan", "بيفتح مع اشتراكك")}
    </span>
  );
}
