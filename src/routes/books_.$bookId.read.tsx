import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import type { OpenStage } from "@/components/books/mine/my-book-pdf";
import type { MyBookSource } from "@/components/books/mine/my-book-source";
import { BookOpening } from "@/components/books/reader/BookOpening";
import { BookReader } from "@/components/books/reader/BookReader";
import { openLibraryBookSource } from "@/components/books/reader/library-book-source";
import { useAuth } from "@/hooks/useAuth";
import { useBookStore } from "@/hooks/useBookStore";
import { BookRefusedError, offerPrice, offerState } from "@/lib/book-store";
import { loadReaderBook, loadReadingPlace, type ReaderBook } from "@/lib/book-reader-data";
import { clampPage } from "@/lib/user-books";
import { learnerText as lt } from "@/lib/learner-language";

type ReaderSearch = { page?: number };

export const Route = createFileRoute("/books_/$bookId/read")({
  validateSearch: (search: Record<string, unknown>): ReaderSearch => {
    const page = Math.floor(Number(search.page));
    return Number.isFinite(page) && page >= 1 && page <= 5000 ? { page } : {};
  },
  head: () => ({
    meta: [{ title: "Reading — Uzywa" }, { name: "robots", content: "noindex" }],
  }),
  component: ReaderRoute,
});

function ReaderRoute() {
  const { bookId } = Route.useParams();
  const { page } = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading, isAdmin } = useAuth();

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, navigate, user]);

  const book = useQuery({
    queryKey: ["book-reader", bookId],
    queryFn: () => loadReaderBook(bookId),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  // A book with a file is read straight from its PDF (its words can be selected at once, and
  // nothing has to be prepared first); a book prepared before, with no file, reads its pictures.
  const filePath = book.data?.filePath ?? null;
  const fromPdf = Boolean(filePath);
  const canRead = Boolean(book.data && (filePath || book.data.prepared));
  // One of Uzywa's own books that is sold and not bought by this reader: the way to buy it, in
  // place of the book. (The server refuses its file too.)
  const store = useBookStore(Boolean(user));
  const offer = store.items.find((item) => item.offer.bookId === bookId)?.offer ?? null;
  const [refused, setRefused] = useState(false);
  const toBuy = Boolean(offer && offerState(offer, isAdmin) === "buy");
  const mayRead = !store.loading && !toBuy;

  // Where this reader stopped, unless the address names a page (a refresh, a shared link).
  const [start, setStart] = useState<number | null>(page ?? null);
  // True when the reader is taken back to where they stopped (for «رجعتك لصفحة n»).
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (start !== null || !user || !canRead) return;
    let live = true;
    void loadReadingPlace(bookId).then((place) => {
      if (!live) return;
      setResumed(Boolean(place && place > 1));
      setStart(place ?? 1);
    });
    return () => {
      live = false;
    };
  }, [canRead, bookId, start, user]);

  // The PDF is opened once per visit, and closed (its drawn pages let go) on leaving.
  const [source, setSource] = useState<MyBookSource | null>(null);
  const [openFailed, setOpenFailed] = useState(false);
  const [stage, setStage] = useState<OpenStage | null>(null);
  useEffect(() => {
    if (!filePath || !user || !mayRead) return;
    let live = true;
    let opened: MyBookSource | null = null;
    setOpenFailed(false);
    setRefused(false);
    openLibraryBookSource(
      { id: bookId, filePath },
      { onStage: (next) => live && setStage(next) },
    ).then(
      (s) => {
        if (!live) return s.close();
        opened = s;
        setSource(s);
      },
      (cause) => {
        if (!live) return;
        setRefused(cause instanceof BookRefusedError && cause.reason === "book_not_bought");
        setOpenFailed(true);
      },
    );
    return () => {
      live = false;
      opened?.close();
      setSource(null);
    };
  }, [bookId, filePath, user, mayRead]);

  const reader: ReaderBook | null = useMemo(
    () =>
      book.data && source
        ? {
            ...book.data,
            language: book.data.language || (source.manifest.dir === "rtl" ? "ar" : ""),
            pageCount: source.total,
          }
        : null,
    [book.data, source],
  );

  // The opening screen stays over the reader until it has had its moment (BookOpening.tsx):
  // "on" while it shows alone, "reveal" while it fades with the reader underneath, then "off".
  const [veil, setVeil] = useState<"on" | "reveal" | "off">("on");
  useEffect(() => setVeil("on"), [bookId]);

  const readerView =
    fromPdf && reader && source && start !== null && user ? (
      <BookReader
        key={bookId}
        book={reader}
        userId={user.id}
        startPage={clampPage(start, source.total)}
        resumed={resumed}
        source={source}
      />
    ) : !fromPdf && mayRead && book.data && book.data.prepared && start !== null && user ? (
      <BookReader
        key={bookId}
        book={book.data}
        userId={user.id}
        startPage={start}
        resumed={resumed}
      />
    ) : null;

  const message = book.isError
    ? lt(
        "ما قدرت أفتح الكتاب. تأكد من النت وجرّب كمان مرة.",
        "I couldn't open the book. Check your connection and try again.",
      )
    : book.data === null || (book.data && !canRead)
      ? lt("هاد الكتاب مش متاح.", "This book isn't available.")
      : toBuy || refused
        ? lt(
            "هاد الكتاب من كتب يوزيوا اللي بتنباع لحالها. اشتريه مرة وحدة وبيضل إلك.",
            "This is one of Uzywa's own books, sold on its own. Buy it once and it stays yours.",
          )
        : openFailed
          ? lt(
              "ما قدرت أفتح ملف الكتاب. تأكد من النت وجرّب كمان مرة.",
              "I couldn't open the book's file. Check your connection and try again.",
            )
          : "";

  // One shape throughout (the reader first), so the reader is never mounted twice.
  if (!message)
    return (
      <>
        {veil !== "on" && readerView}
        {(veil !== "off" || !readerView) && (
          <BookOpening
            key={bookId}
            ar={lt("ar", "en") === "ar"}
            title={book.data?.title ?? ""}
            status={openingLine(stage)}
            share={stage?.step === "file" ? stage.share : null}
            rtlBook={book.data?.language === "ar"}
            ready={Boolean(readerView)}
            onReveal={() => setVeil("reveal")}
            onGone={() => setVeil("off")}
          />
        )}
      </>
    );

  return (
    <div
      className="edith-premium grid min-h-[100dvh] place-items-center bg-[#f4f4f8] p-6 text-[var(--pp-ink)]"
      dir="rtl"
    >
      <div className="grid max-w-sm justify-items-center gap-4 text-center">
        <p className="text-[16px]">{message}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {toBuy && offer && (
            <Link
              to="/checkout"
              search={{ book: offer.slug } as never}
              className="rita-btn rita-btn-primary"
            >
              {lt("اشتري الكتاب", "Buy the book")} · {offerPrice(offer)}
            </Link>
          )}
          <Link to="/books" className="rita-btn rita-btn-soft gap-2">
            <ArrowRight size={15} aria-hidden="true" /> {lt("المكتبة", "Library")}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** One line under the cube while the book opens. */
function openingLine(stage: OpenStage | null): string {
  if (stage?.step === "file")
    return stage.share !== null && stage.share > 0 && stage.share < 1
      ? lt(
          `عم بنزّل الكتاب… ${Math.round(stage.share * 100)}%`,
          `Downloading the book… ${Math.round(stage.share * 100)}%`,
        )
      : lt("عم بفتح الكتاب…", "Opening the book…");
  if (stage?.step === "page") return lt("عم بجهّز أول صفحة…", "Getting the first page ready…");
  return lt("عم بفتح الكتاب…", "Opening the book…");
}
