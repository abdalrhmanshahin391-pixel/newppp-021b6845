# The starter library (20 books)

A first shelf for `/books`: 20 well-known books with covers and short Arabic descriptions, and a
button for the admin to add each book's PDF later.

## What is in it

| Shelf (category)                        | Books                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| حكمة واستراتيجية — Wisdom & Strategy    | The Art of War, Meditations, The Book of Five Rings, The Prince, Tao Te Ching, The Autobiography of Benjamin Franklin |
| روايات كلاسيكية — Classic Novels        | Pride and Prejudice, Jane Eyre, The Great Gatsby, A Christmas Carol                                                   |
| غموض وتحقيق — Mystery & Detective       | The Adventures of Sherlock Holmes, The Hound of the Baskervilles                                                      |
| رعب وقوطي — Gothic & Horror             | Dracula, Frankenstein, The Picture of Dorian Gray, The Strange Case of Dr. Jekyll and Mr. Hyde                        |
| مغامرات وخيال علمي — Adventure & Sci-Fi | Treasure Island, The Time Machine                                                                                     |
| خيال وحكايات — Fantasy & Fairy Tales    | Alice's Adventures in Wonderland, The Wonderful Wizard of Oz                                                          |

Five of the twenty are strategy and wisdom; the rest are stories.

## Where it comes from (and the rights)

- **Texts:** the editions of [Standard Ebooks](https://standardebooks.org), which are in the public
  domain (the originals and the translations used: Giles 1910, Long 1862, Marriott 1908, Legge 1891).
  They are what the PDFs below are made from.
- **Covers:** the covers of the same editions. Each is adapted from a public-domain painting (the
  editions' colophons name them: for example _Portrait of the Imperial Bodyguard Zhanyinbao_ for
  The Art of War). They were scaled to 600×900 WebP.
- **«The Book of Five Rings»:** every English translation in circulation (Harris 1974, Cleary,
  Bennett, Wilson…) is protected. An Internet Archive copy carries a "public domain" label, but its
  first pages show it is Victor Harris's 1974 translation, so it is **not** used. The book is added
  as a **draft** (hidden from readers, no rights check) with a cover drawn for Uzywa
  (`docs/books-starter-library/five-rings-cover.html`). To publish it, upload a text you have the
  right to use, then tick the rights check in the book's editor.
- **Descriptions:** written for Uzywa.
- The rights check is set on the 19 public-domain books by the migration, on the basis of Standard
  Ebooks' public-domain determination (United States law). The admin decides if that is enough for
  their audience.

## How it is built

- `supabase/starter-books/books.json` is the one place the data is written.
- `node scripts/build-starter-books-sql.mjs` builds
  `supabase/migrations/20261117120000_books_starter_library.sql` from it (a test fails when the
  two differ).
- The migration only **adds**: it reuses a category whose Arabic or English name exists, skips a
  book that is already there (same import key, or the same title and author), and can be run
  again. It needs the library updates (status, import key) from before. No timer, no Edge Function.
- Covers: `public/book-covers/<slug>.webp`. `cover_path` holds `/book-covers/<slug>.webp`; the
  page uses an address like that as it is (`isSiteCover`, `coverUrl`). Replacing a cover in the
  book editor uploads to the covers bucket as before and never tries to remove a site cover.
- `scripts/test-books-db.sh` applies the migration after the rule tests, twice, then
  `supabase/tests/books/80_books_starter_library_test.sql` checks the result.

## The PDFs

The books come **without files**. Readers see «الملف لسا مش جاهز» until the admin adds one:

1. Open `/books`, click the book, and press **«ارفع ملف الكتاب»** (admins only).
2. Choose the PDF (up to 500 MB). It goes up in resumable parts (with a progress bar and
   «إلغاء»); the book then points to it.
3. The book is prepared for reading by itself (as in the editor); keep the page open until it
   finishes. «ابدأ القراءة» then opens the site's reader.

PDFs for the 19 public-domain books were made from the Standard Ebooks single-page HTML (printed
with Chromium to A5, 10 pt): the whole book each, 16 MB together. They are served by the site from
`public/starter-books/<slug>.pdf` (list: `src/lib/starter-book-files.ts`). Uzywa's own books are not
there: they can be sold, so the server keeps them (`src/server-files/own-books`,
`/api/books/file`) and the database says who may open one (`20261222100000_book_store.sql`).

**All at once:** Admin → Books → «استيراد» → **«ارفع ملفات الكتب المجانية»**. It puts each file on
its book (found by title and author), one after another, through the same upload as the button
above, with a line per book («جاهز», «بدون ملف», «مش بالمكتبة», «ما زبط»). A book that already has
a file, an archived book, or one not in the library is left alone, so pressing it again never
doubles a file. Keep the page open until it finishes. «The Book of Five Rings» has no file.

## Adding more books later

Add the book to `books.json` (and its `<slug>.webp` cover), run the build script, and apply the
new migration file under a new date, or add the book in the admin as usual.

## The French story shelf (30 books, Dec 2026)

Graded readers for learners of French, like the 20 German ones: 8 at A1, 9 at A2, 8 at B1, 5 at B2,
9 to 15 pages each. Eighteen are new stories written for Uzywa. Twelve retell or shorten works whose
authors died long ago (Perrault, La Fontaine, Leprince de Beaumont, Galland, Voltaire, Hugo, Dumas,
Verne, Maupassant), in Uzywa's own words, so no modern edition or translation is used. No native
French reader has read them yet.

- **Texts:** `supabase/french-books/texts/<slug>.md`. **Titles, levels, Arabic names and
  descriptions:** `supabase/french-books/books.json`.
- **PDFs:** `python3 scripts/french-books/build_pdfs.py` (it writes the page counts back into
  `books.json`). **Covers:** `python3 scripts/french-books/build_covers.py`.
- **Rows:** `node scripts/build-french-books-sql.mjs` builds
  `supabase/migrations/20261225150000_books_french_library.sql`. It only adds, can be run again, and
  leaves a book the admin already has alone. Publish the site first, then run it: the covers and PDFs
  are files of the site.
- **Checks:** `src/lib/books-french.test.ts` (texts, files and SQL agree),
  `supabase/tests/books/89_books_french_library_test.sql` (the rows), and the two browser checks,
  `check-library-look.mjs` (what a learner of French sees) and `check-own-books.mjs` (a French book
  open in the reader).

## The Spanish story shelf (30 books, Dec 2026)

The Spanish twin of the French shelf, number for number: 8 at A1, 9 at A2, 8 at B1, 5 at B2, 9 to 16
pages each. Eighteen are new stories written for Uzywa. Twelve retell or shorten works whose authors
died long ago (Calila e Dimna, don Juan Manuel, Lazarillo de Tormes, Cervantes, Calderón, Samaniego
and Iriarte, Irving, Alarcón, Bécquer, Galdós, Coloma) or folk tales, in Uzywa's own words, so no
modern edition or translation is used. The Spanish is Spain's («vosotros», «coche», «móvil»), as the
last page of every book says; people in the stories set in Peru, Mexico or Uruguay speak as there. No
native Spanish reader has read them yet.

- **Texts:** `supabase/spanish-books/texts/<slug>.md`. **Titles, levels, Arabic names and
  descriptions:** `supabase/spanish-books/books.json`.
- **PDFs:** `python3 scripts/spanish-books/build_pdfs.py` (it writes the page counts back into
  `books.json`). **Covers:** `python3 scripts/spanish-books/build_covers.py`.
- **Rows:** `node scripts/build-spanish-books-sql.mjs` builds
  `supabase/migrations/20261225223000_books_spanish_library.sql` (the drizzle copy is the same file).
  It only adds, can be run again, and leaves a book the admin already has alone. Publish the site
  first, then run it: the covers and PDFs are files of the site.
- **Checks:** `src/lib/books-spanish.test.ts`,
  `supabase/tests/books/89b_books_spanish_library_test.sql`, and the two browser checks,
  `check-library-look.mjs` (what a learner of Spanish sees) and `check-own-books.mjs` (a Spanish book
  open in the reader).

## The Armenian story shelf (30 books, Dec 2026)

The Armenian twin of the French and Spanish shelves, number for number: 8 at A1, 9 at A2, 8 at B1, 5 at
B2, 9 to 13 pages each. The language is **Eastern Armenian** in the spelling used in Armenia, as the last
page of every book says; Western Armenian is not used. Eighteen are new stories written for Uzywa.
Twelve retell or shorten works whose authors died long ago (Vardan Aygektsi's fables, Movses Khorenatsi,
Hovhannes Tumanyan, Ghazaros Aghayan, Hakob Paronyan, Alexander Shirvanzade) or a folk tale, in Uzywa's
own words. Paronyan wrote in Western Armenian: his book here is a free, short retelling in Eastern
Armenian. «Քաոս» is a long novel: here it is a free, very short telling of a few of its people.

**Not checked yet:** no native Armenian reader has read them. They were written and read a second time
here, and every word was looked up in an Armenian spelling dictionary, which finds a wrong letter but not
a sentence that sounds foreign.

- **Texts:** `supabase/armenian-books/texts/<slug>.md`. **Titles, levels, Arabic names and
  descriptions:** `supabase/armenian-books/books.json`.
- **PDFs:** `python3 scripts/armenian-books/build_pdfs.py` (it writes the page counts back into
  `books.json`). **Covers:** `python3 scripts/armenian-books/build_covers.py`. Both use the Armenian fonts
  in `scripts/armenian-books/fonts` (SIL Open Font License).
- **Rows:** `node scripts/build-armenian-books-sql.mjs` builds
  `supabase/migrations/20261227150000_books_armenian_library.sql` (the drizzle copy, 0077, is the same
  file; 0072 to 0076 are the Armenian course's). It only adds, can be run again, and leaves a book the
  admin already has alone. Publish the site first, then run it: the covers and PDFs are files of the site.
- **In the reader:** Armenian letters count as the book's language, «։» ends a sentence, and the marks
  written inside a word (ո՞վ, արի՛) do not split it (`books-reader.ts`, `book-word-lesson.ts`,
  `book-ring.ts`).
- **Checks:** `src/lib/books-armenian.test.ts`,
  `supabase/tests/books/89c_books_armenian_library_test.sql`, and the two browser checks,
  `check-library-look.mjs` (what a learner of Armenian sees) and `check-own-books.mjs` (an Armenian book
  open in the reader).

## The Japanese story shelf (30 books, Dec 2026)

The Japanese twin of the French, Spanish and Armenian shelves, number for number: 8 at A1, 9 at A2, 8 at
B1, 5 at B2, 10 to 18 pages each. Eighteen are new stories written for Uzywa. Twelve retell or shorten old
tales (Momotaro, the crane wife, The Tale of the Bamboo Cutter, rakugo jokes) and works whose authors died
long ago (Natsume Soseki, Mori Ogai, Akutagawa, Arishima, Miyazawa Kenji, Lafcadio Hearn). The Hearn tales
are told from his English book, not from a Japanese translation. The author line of a retelling ends in
«より» («from»), and the last page says what was shortened.

**Not checked yet:** no native Japanese reader has read them. They were written and read a second time
here; the reading of every kanji was made with a dictionary program (Sudachi, checked against Janome) and
the words with more than one reading were settled one by one in their sentence.

- **Texts:** `supabase/japanese-books/texts/<slug>.md`, with the reading of every kanji word after it, as
  Aozora Bunko writes them: `朝《あさ》`, and `｜` where the word starts if that is not clear. A1 has spaces
  between its phrases, like first readers in Japan. **Titles, levels, Arabic names and descriptions:**
  `supabase/japanese-books/books.json`.
- **PDFs:** `python3 scripts/japanese-books/build_pdfs.py` (it writes the page counts back into
  `books.json`; needs fpdf2, fonttools and pypdf). The readings are **drawn** over the words, not written
  as text: a selection, the search and Emith get «朝», never «あさ朝». Lines break by the Japanese rules (no
  «。» or small «ょ» at the start of a line).
- **Fonts:** `scripts/japanese-books/make_fonts.py` cuts the three open fonts (SIL Open Font License) to
  the letters the books use. Run it again when a text gets a new kanji; the build stops if one is missing.
- **Covers:** `python3 scripts/japanese-books/build_covers.py`.
- **Rows:** `node scripts/build-japanese-books-sql.mjs` builds
  `supabase/migrations/20261228150000_books_japanese_library.sql` (the drizzle copy, 0083, is the same
  file; 0078 to 0082 are the Japanese course's). It only adds, can be run again, and leaves a book the
  admin already has alone. Publish the site first, then run it: the covers and PDFs are files of the site.
- **In the reader:** Japanese has no spaces, so `book-japanese.ts` finds the words (the browser's own word
  breaker, with a verb and its endings joined and particles left alone): a tap takes one word, «。» ends a
  sentence, lines are joined without a space, and Emith is asked for the reading of each word. A word cut
  by the end of a line is tapped as two parts.
- **Checks:** `src/lib/books-japanese.test.ts`, `src/lib/book-japanese.test.ts`,
  `supabase/tests/books/89d_books_japanese_library_test.sql`, and the two browser checks,
  `check-library-look.mjs` (what a learner of Japanese sees) and `check-own-books.mjs` (a Japanese book
  open in the reader).

## The Korean story shelf (30 books, Dec 2026)

The Korean twin of the French, Spanish, Armenian and Japanese shelves, number for number: 8 at A1, 9 at A2,
8 at B1, 5 at B2, 9 to 13 pages each. Eighteen are new stories written for Uzywa. Twelve retell or shorten
old tales (the sun and the moon, the tiger and the persimmon, Heungbu, the rabbit and the turtle, Simcheong,
Janghwa and Hongnyeon, Hong Gildong) and works whose authors died long ago (Park Jiwon, Bang Jeonghwan,
Hyeon Jingeon, Kim Yujeong, Yi Hyoseok). The author line of a retelling ends in «원작» («original by»), and
the last page says what was shortened.

**Not checked yet:** no native Korean reader has read them. They were written and read a second time here;
the spelling was checked with the Hunspell Korean dictionary and the spacing with Kiwi.

- **Texts:** `supabase/korean-books/texts/<slug>.md`, plain Korean with normal spaces. A1 and A2 tell their
  story in the polite spoken style (해요체), B1 and B2 in the written style of novels (-다). **Titles, levels,
  Arabic names and descriptions:** `supabase/korean-books/books.json`.
- **PDFs:** `python3 scripts/korean-books/build_pdfs.py` (it writes the page counts back into `books.json`;
  needs reportlab). A line ends only at a space, so a word is whole wherever it is tapped.
- **Fonts:** `scripts/korean-books/make_fonts.py` cuts the open fonts (SIL Open Font License) to the letters
  the books use. Run it again when a text gets a new syllable; the build stops if one is missing.
- **Covers:** `python3 scripts/korean-books/build_covers.py` (it uses the drawing tools of the Japanese and
  French covers).
- **Rows:** `node scripts/build-korean-books-sql.mjs` builds
  `supabase/migrations/20261229150000_books_korean_library.sql` (the drizzle copy, 0089, is the same file;
  0084 to 0088 are the Korean course's). It only adds, can be run again, and leaves a book the admin already
  has alone. Publish the site first, then run it: the covers and PDFs are files of the site.
- **In the reader:** Korean has spaces, so a word is cut as in the European languages, with its particle or
  ending on it. Emith is asked for the dictionary form of a verb (갔어요: 가다) and what a particle does.
- **Checks:** `src/lib/books-korean.test.ts`, `supabase/tests/books/89e_books_korean_library_test.sql`, and
  the two browser checks, `check-library-look.mjs` (what a learner of Korean sees) and `check-own-books.mjs`
  (a Korean book open in the reader).
