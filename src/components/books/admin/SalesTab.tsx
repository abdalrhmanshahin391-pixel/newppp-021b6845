// «كتب للبيع»: the library's section of Uzywa's own books. For each: its price, whether it shows in
// the section, and the lock. Unlocked, a book opens as the rest of the library does; locked, only
// whoever bought it opens it. Prices also have to reach Dodo (the payment company), with the button
// at the end; a price changed here and not sent there would charge the old one, so saving a price
// says so.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Lock, LockOpen, Plus, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/legacy-client";
import type { Book } from "@/lib/books";
import { ADMIN_LIBRARY_QUERY_KEY, coverUrl } from "@/lib/books-data";
import { centsFromText } from "@/lib/book-store";
import { adminSendBooksToDodo } from "@/lib/plans-admin.functions";
import {
  Badge,
  field,
  GOLD_TONE,
  GREY_TONE,
  label,
  muted,
  Notice,
  sectionTitle,
  type Run,
} from "./admin-ui";

type Row = {
  book_id: string;
  slug: string;
  title: string;
  alt_title: string;
  cover_path: string | null;
  status: string;
  price_cents: number | null;
  currency: string;
  locked: boolean;
  active: boolean;
  in_dodo_test: boolean;
  in_dodo_live: boolean;
  sold: number;
};

type Save = Pick<Row, "book_id" | "price_cents" | "locked" | "active">;

async function loadSales(): Promise<Row[] | null> {
  const { data, error } = await supabase.rpc("book_store_admin");
  if (error) {
    if (/PGRST202|42883/.test(error.code ?? "")) return null;
    throw new Error(error.message);
  }
  return data as Row[];
}

async function saveSale(row: Save) {
  const { error } = await supabase.rpc("book_store_save", {
    p_book: row.book_id,
    p_price_cents: row.price_cents,
    p_locked: row.locked,
    p_active: row.active,
  });
  if (!error) return;
  if (/book_store_needs_price/.test(error.message)) throw new Error("حط السعر قبل ما تشغّل القفل.");
  throw new Error(error.message);
}

export function SalesTab({ books, busy, run }: { books: Book[]; busy: string; run: Run }) {
  const sales = useQuery({ queryKey: [...ADMIN_LIBRARY_QUERY_KEY, "sales"], queryFn: loadSales });
  const sendToDodo = useServerFn(adminSendBooksToDodo);
  const [adding, setAdding] = useState("");
  const [sent, setSent] = useState<{ ok: boolean; text: string }[]>([]);

  if (sales.isLoading)
    return (
      <div className="grid place-items-center py-16">
        <Loader2 className="animate-spin" />
      </div>
    );
  if (sales.isError) return <Notice>ما انفتحت بيانات البيع: {sales.error.message}</Notice>;
  if (!sales.data)
    return (
      <Notice>
        قسم الكتب للبيع بيشتغل بعد ما يتطبّق تحديث قاعدة البيانات ‏20261222130000 (‏books_store).
      </Notice>
    );
  const rows = sales.data;
  const others = books.filter(
    (b) => b.status === "published" && !rows.some((row) => row.book_id === b.id),
  );

  return (
    <section className="space-y-5" aria-labelledby="sales-title">
      <div>
        <h2 id="sales-title" className={sectionTitle}>
          كتب للبيع
        </h2>
        <p className={muted}>
          كتب Uzywa الخاصة، بقسم لحالها بأول المكتبة. طول ما القفل مطفي الكتاب بيفتح زي باقي كتب
          المكتبة. لما تشغّله ما بيفتح إلا للي اشتراه، حتى لو القارئ مشترك.
        </p>
      </div>
      <ul className="grid gap-4">
        {rows.map((row) => (
          <SaleRow
            key={`${row.book_id}:${row.price_cents}:${row.locked}:${row.active}`}
            row={row}
            busy={busy}
            onSave={(next, done) => run(`sale-${row.book_id}`, () => saveSale(next), done)}
          />
        ))}
      </ul>

      <div className="flex flex-wrap items-end gap-3 border-t border-[var(--pp-line)] pt-5">
        <label className={`${label} min-w-0 flex-1`}>
          أضف كتاب للقسم
          <select className={field} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">اختار كتاب…</option>
            {others.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} · {b.author}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="rita-btn rita-btn-soft gap-2"
          disabled={!adding || Boolean(busy)}
          onClick={() =>
            void run(
              "sale-add",
              () => saveSale({ book_id: adding, price_cents: null, locked: false, active: true }),
              "انضاف للقسم، ومفتوح لحد ما تشغّل قفله.",
            ).then((ok) => ok && setAdding(""))
          }
        >
          <Plus size={16} aria-hidden="true" /> أضف
        </button>
      </div>

      <div className="space-y-3 border-t border-[var(--pp-line)] pt-5">
        <p className={muted}>
          بعد أي تغيير بالسعر، ابعته لـ Dodo عشان المشتري يدفع نفس الرقم اللي على الموقع.
        </p>
        <button
          type="button"
          className="rita-btn rita-btn-primary gap-2"
          disabled={Boolean(busy)}
          onClick={() =>
            void run("sale-dodo", async () => {
              const { mode, results } = await sendToDodo();
              setSent([
                { ok: true, text: mode === "live" ? "Dodo: الوضع الحقيقي" : "Dodo: وضع التجربة" },
                ...results.flatMap(({ sync }) => [
                  ...sync.done.map((text) => ({ ok: true, text })),
                  ...sync.failed.map((f) => ({ ok: false, text: `${f.id}: ${f.reason}` })),
                ]),
              ]);
            })
          }
        >
          {busy === "sale-dodo" ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Send size={16} aria-hidden="true" />
          )}
          ابعث الأسعار لـ Dodo
        </button>
        {sent.length > 0 && (
          <ul className="grid gap-1 text-[14px]" role="status">
            {sent.map(({ ok, text }) => (
              <li key={text} dir="auto" className={ok ? "" : "font-semibold text-[#8c1a31]"}>
                {text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function SaleRow({
  row,
  busy,
  onSave,
}: {
  row: Row;
  busy: string;
  onSave: (next: Save, done: string) => Promise<boolean>;
}) {
  const [price, setPrice] = useState(row.price_cents === null ? "" : String(row.price_cents / 100));
  const cents = centsFromText(price);
  const bad = Number.isNaN(cents);
  const changed = !bad && cents !== row.price_cents;
  const cover = coverUrl(row.cover_path);
  const save = (patch: Partial<Save>, done: string) =>
    void onSave(
      {
        book_id: row.book_id,
        price_cents: row.price_cents,
        locked: row.locked,
        active: row.active,
        ...patch,
      },
      done,
    );
  return (
    <li className="flex flex-wrap items-start gap-4 rounded-2xl border border-[var(--pp-line)] p-4">
      {cover && (
        <img src={cover} alt="" width={64} height={96} className="rounded-md object-cover" />
      )}
      <div className="min-w-0 flex-1 basis-60 space-y-3">
        <div>
          <p className="text-[17px] font-semibold" dir="auto">
            {row.title}
          </p>
          <p className={muted}>{row.alt_title}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={row.locked ? GOLD_TONE : GREY_TONE}>
              {row.locked ? "مقفول: للي اشتراه بس" : "مفتوح"}
            </Badge>
            <Badge tone={GREY_TONE}>انباع {row.sold}</Badge>
            {!row.active && <Badge tone={GREY_TONE}>مخفي من القسم</Badge>}
            {row.price_cents !== null && !row.in_dodo_live && !row.in_dodo_test && (
              <Badge tone={GOLD_TONE}>السعر لسا ما انبعت لـ Dodo</Badge>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className={label}>
            السعر بالدولار
            <input
              className={`${field} w-32`}
              inputMode="decimal"
              dir="ltr"
              value={price}
              placeholder="لسا ما في"
              aria-invalid={bad}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="rita-btn rita-btn-soft"
            disabled={!changed || Boolean(busy)}
            onClick={() =>
              save({ price_cents: cents }, "انحفظ السعر. ابعته لـ Dodo من الزر تحت كمان.")
            }
          >
            احفظ السعر
          </button>
        </div>
        {bad && (
          <p className="text-[14px] font-semibold text-[#8c1a31]">
            اكتب رقم بين 0.50 و1000، مثل 9 أو 9.50.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`rita-btn gap-2 ${row.locked ? "rita-btn-soft" : "rita-btn-primary"}`}
          disabled={Boolean(busy) || (!row.locked && row.price_cents === null)}
          aria-pressed={row.locked}
          onClick={() =>
            save(
              { locked: !row.locked },
              row.locked ? "انطفى القفل، والكتاب مفتوح." : "اشتغل القفل: الكتاب للي بيشتريه بس.",
            )
          }
        >
          {row.locked ? (
            <LockOpen size={16} aria-hidden="true" />
          ) : (
            <Lock size={16} aria-hidden="true" />
          )}
          {row.locked ? "اطفي القفل" : "شغّل قفل الشراء"}
        </button>
        <button
          type="button"
          className="rita-btn rita-btn-quiet"
          disabled={Boolean(busy)}
          onClick={() =>
            save({ active: !row.active }, row.active ? "انخفى من القسم." : "رجع يبيّن بالقسم.")
          }
        >
          {row.active ? "شيله من القسم" : "رجّعه للقسم"}
        </button>
      </div>
    </li>
  );
}
