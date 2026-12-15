import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, ImagePlus, Plus, Save, Send, Trash2, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { guardRedirect } from "@/lib/guard-redirect";
import { SiteHeader } from "@/components/SiteHeader";
import { supabase } from "@/integrations/supabase/legacy-client";
import { InboxPreview } from "@/components/header/NewsInbox";
import { invalidateSiteNews } from "@/hooks/useSiteNews";
import {
  EMITH_POSES,
  KIND_LABEL,
  NEWS_FIELDS,
  NEWS_IMAGE_BUCKET,
  NEWS_IMAGE_MAX_BYTES,
  NEWS_LIMITS,
  pick,
  safeLink,
  type EmithPose,
  type InboxItem,
  type SiteNews,
  type SiteNewsKind,
} from "@/lib/site-news";

export const Route = createFileRoute("/admin/news")({
  head: () => ({
    meta: [
      { title: "News inbox — Admin" },
      { name: "description", content: "Write the news and updates that reach every learner's inbox." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminNews,
});

const FIELD =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary";
const LABEL = "text-[11px] font-black uppercase tracking-widest text-muted-foreground";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

type Draft = Omit<SiteNews, "id" | "created_at" | "updated_at"> & { id: string | null };

const emptyDraft = (): Draft => ({
  id: null,
  kind: "news",
  title_ar: "",
  title_en: "",
  body_ar: "",
  body_en: "",
  image_path: null,
  art: null,
  link_url: null,
  link_label_ar: null,
  link_label_en: null,
  sort_order: 0,
  status: "draft",
  published_at: null,
});

async function loadAll(): Promise<{ rows: SiteNews[]; reads: Record<string, number> }> {
  const { data, error } = await supabase
    .from("site_news")
    .select(NEWS_FIELDS)
    .order("kind", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as SiteNews[];
  const counts = await Promise.all(
    rows
      .filter((row) => row.status === "published")
      .map(async (row) => {
        const { count } = await supabase
          .from("site_news_reads")
          .select("news_id", { count: "exact", head: true })
          .eq("news_id", row.id);
        return [row.id, count ?? 0] as const;
      }),
  );
  return { rows, reads: Object.fromEntries(counts) };
}

function AdminNews() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["admin-site-news"], queryFn: loadAll, enabled: isAdmin, staleTime: 15_000 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [view, setView] = useState<"row" | "detail">("detail");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !isAdmin) guardRedirect(navigate);
  }, [loading, isAdmin, navigate]);

  // The picture of the item being edited, as a short-lived signed link.
  useEffect(() => {
    let cancelled = false;
    const path = draft?.image_path;
    if (!path) {
      setImagePreview(null);
      return;
    }
    supabase.storage
      .from(NEWS_IMAGE_BUCKET)
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!cancelled) setImagePreview(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [draft?.image_path]);

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const preview = useMemo<InboxItem | null>(() => {
    if (!draft) return null;
    const now = new Date().toISOString();
    return {
      ...draft,
      id: draft.id ?? "preview",
      created_at: now,
      arrived_at: draft.published_at ?? now,
      unread: true,
      image_url: imagePreview,
      link_url: safeLink(draft.link_url),
    };
  }, [draft, imagePreview]);

  const problems = useMemo(() => {
    if (!draft) return [];
    const out: string[] = [];
    if (!draft.title_ar.trim() && !draft.title_en.trim()) out.push("Write a title (Arabic or English).");
    if (draft.title_ar.length > NEWS_LIMITS.title || draft.title_en.length > NEWS_LIMITS.title)
      out.push(`Titles are ${NEWS_LIMITS.title} characters at most.`);
    if (draft.body_ar.length > NEWS_LIMITS.body || draft.body_en.length > NEWS_LIMITS.body)
      out.push(`The text is ${NEWS_LIMITS.body} characters at most.`);
    if (draft.link_url && !safeLink(draft.link_url))
      out.push("The link must be a page of the site (starting with /) or an https:// address.");
    return out;
  }, [draft]);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["admin-site-news"] });
    invalidateSiteNews(qc);
  }

  function row(d: Draft) {
    return {
      kind: d.kind,
      title_ar: d.title_ar.trim(),
      title_en: d.title_en.trim(),
      body_ar: d.body_ar.trim(),
      body_en: d.body_en.trim(),
      image_path: d.image_path,
      art: d.image_path ? null : d.art,
      link_url: d.link_url?.trim() || null,
      link_label_ar: d.link_label_ar?.trim() || null,
      link_label_en: d.link_label_en?.trim() || null,
      sort_order: d.sort_order,
      status: d.status,
      published_at: d.published_at,
    };
  }

  async function save(patch: Partial<Draft> = {}, done = "Saved.") {
    if (!draft) return;
    const next = { ...draft, ...patch };
    if (problems.length) {
      setMessage({ tone: "bad", text: problems[0]! });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = next.id
      ? await supabase.from("site_news").update(row(next)).eq("id", next.id).select(NEWS_FIELDS).single()
      : await supabase.from("site_news").insert(row(next)).select(NEWS_FIELDS).single();
    setBusy(false);
    if (result.error) {
      setMessage({ tone: "bad", text: result.error.message });
      return;
    }
    setDraft({ ...(result.data as SiteNews) });
    setMessage({ tone: "ok", text: done });
    await refresh();
  }

  async function remove() {
    if (!draft?.id || draft.kind === "welcome") return;
    if (!window.confirm("Delete this message for everyone? This can't be undone.")) return;
    setBusy(true);
    const { error } = await supabase.from("site_news").delete().eq("id", draft.id);
    if (!error && draft.image_path) await supabase.storage.from(NEWS_IMAGE_BUCKET).remove([draft.image_path]);
    setBusy(false);
    if (error) return setMessage({ tone: "bad", text: error.message });
    setDraft(null);
    setMessage({ tone: "ok", text: "Deleted." });
    await refresh();
  }

  async function upload(file: File) {
    if (!draft) return;
    if (!IMAGE_TYPES.includes(file.type)) return setMessage({ tone: "bad", text: "Use a PNG, JPG, WebP or GIF picture." });
    if (file.size > NEWS_IMAGE_MAX_BYTES) return setMessage({ tone: "bad", text: "The picture is over 4 MB." });
    setBusy(true);
    const ext = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `news/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from(NEWS_IMAGE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) return setMessage({ tone: "bad", text: error.message });
    set({ image_path: path, art: null });
    setMessage({ tone: "ok", text: "Picture added. Save to keep it." });
  }

  if (loading || !isAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
      </div>
    );
  }

  const rows = list.data?.rows ?? [];
  const reads = list.data?.reads ?? {};

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 pb-24 pt-28 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-foreground">News inbox</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              What you publish here lands in every learner's envelope in the top bar, with a red
              count until they read it. Drafts stay here; nobody sees them.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(emptyDraft());
              setMessage(null);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background"
          >
            <Plus size={16} /> New message
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)_420px]">
          {/* The list */}
          <aside className="grid content-start gap-2">
            {list.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {list.isError && <p className="text-sm text-destructive">Couldn't load the messages.</p>}
            {rows.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDraft({ ...item });
                  setMessage(null);
                }}
                className={`rounded-2xl border p-3 text-start transition ${
                  draft?.id === item.id ? "border-foreground bg-card" : "border-border bg-card/60 hover:bg-card"
                }`}
              >
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                    {KIND_LABEL[item.kind].en}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      item.status === "published" ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {item.status === "published" ? "Published" : "Draft"}
                  </span>
                </div>
                <div className="mt-2 line-clamp-2 text-sm font-bold text-foreground" dir="auto">
                  {pick(item.title_ar, item.title_en, "ar")}
                </div>
                {item.status === "published" && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    Read by {reads[item.id] ?? 0} {reads[item.id] === 1 ? "learner" : "learners"}
                  </div>
                )}
              </button>
            ))}
          </aside>

          {/* The editor */}
          <section className="grid content-start gap-4">
            {!draft ? (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                Pick a message on the left, or write a new one.
              </div>
            ) : (
              <>
                <div className="grid gap-3 rounded-2xl border border-border bg-card p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1">
                      <span className={LABEL}>Kind</span>
                      <select
                        className={FIELD}
                        value={draft.kind}
                        disabled={draft.kind === "welcome"}
                        onChange={(e) => set({ kind: e.target.value as SiteNewsKind })}
                      >
                        {draft.kind === "welcome" && <option value="welcome">Welcome</option>}
                        <option value="news">News</option>
                        <option value="update">Update</option>
                      </select>
                    </label>
                    <div className="grid gap-1">
                      <span className={LABEL}>Status</span>
                      <p className="py-2 text-sm text-foreground">
                        {draft.status === "published" ? "Published, learners see it" : "Draft, only you see it"}
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1">
                      <span className={LABEL}>Title (Arabic)</span>
                      <input
                        dir="rtl"
                        className={FIELD}
                        maxLength={NEWS_LIMITS.title}
                        value={draft.title_ar}
                        onChange={(e) => set({ title_ar: e.target.value })}
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className={LABEL}>Title (English)</span>
                      <input
                        dir="ltr"
                        className={FIELD}
                        maxLength={NEWS_LIMITS.title}
                        value={draft.title_en}
                        onChange={(e) => set({ title_en: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1">
                      <span className={LABEL}>Text (Arabic)</span>
                      <textarea
                        dir="rtl"
                        rows={9}
                        className={FIELD}
                        maxLength={NEWS_LIMITS.body}
                        value={draft.body_ar}
                        onChange={(e) => set({ body_ar: e.target.value })}
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className={LABEL}>Text (English)</span>
                      <textarea
                        dir="ltr"
                        rows={9}
                        className={FIELD}
                        maxLength={NEWS_LIMITS.body}
                        value={draft.body_en}
                        onChange={(e) => set({ body_en: e.target.value })}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A blank line starts a new paragraph. Lines that start with • or - become a list.
                    If one language is empty, learners see the other.
                  </p>
                </div>

                <div className="grid gap-3 rounded-2xl border border-border bg-card p-4">
                  <span className={LABEL}>Picture</span>
                  {draft.image_path ? (
                    <div className="flex items-center gap-3">
                      {imagePreview && (
                        <img src={imagePreview} alt="" className="h-16 w-28 rounded-lg object-cover" />
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm"
                        onClick={() => set({ image_path: null })}
                      >
                        <X size={14} /> Remove picture
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => set({ art: null })}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                            !draft.art ? "border-foreground" : "border-border"
                          }`}
                        >
                          None
                        </button>
                        {EMITH_POSES.map((pose) => (
                          <button
                            key={pose}
                            type="button"
                            title={`Emith: ${pose}`}
                            onClick={() => set({ art: pose as EmithPose })}
                            className={`grid h-14 w-14 place-items-end overflow-hidden rounded-full border-2 bg-[#2b6fe0] ${
                              draft.art === pose ? "border-foreground" : "border-transparent"
                            }`}
                          >
                            <img
                              src={`/media/home/emith/emith-${pose}.webp`}
                              alt={pose}
                              className="mx-auto w-4/5 [image-rendering:pixelated]"
                            />
                          </button>
                        ))}
                      </div>
                      <div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => fileInput.current?.click()}
                          className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm"
                        >
                          <ImagePlus size={15} /> Upload a picture (16:9 looks best, up to 4 MB)
                        </button>
                        <input
                          ref={fileInput}
                          type="file"
                          accept={IMAGE_TYPES.join(",")}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void upload(file);
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
                  <label className="grid gap-1 sm:col-span-3">
                    <span className={LABEL}>Button link (optional)</span>
                    <input
                      dir="ltr"
                      className={FIELD}
                      placeholder="/learn or https://…"
                      maxLength={NEWS_LIMITS.link}
                      value={draft.link_url ?? ""}
                      onChange={(e) => set({ link_url: e.target.value || null })}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className={LABEL}>Button (Arabic)</span>
                    <input
                      dir="rtl"
                      className={FIELD}
                      maxLength={NEWS_LIMITS.label}
                      value={draft.link_label_ar ?? ""}
                      onChange={(e) => set({ link_label_ar: e.target.value || null })}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className={LABEL}>Button (English)</span>
                    <input
                      dir="ltr"
                      className={FIELD}
                      maxLength={NEWS_LIMITS.label}
                      value={draft.link_label_en ?? ""}
                      onChange={(e) => set({ link_label_en: e.target.value || null })}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className={LABEL}>Order</span>
                    <input
                      type="number"
                      className={FIELD}
                      value={draft.sort_order}
                      onChange={(e) => set({ sort_order: Number(e.target.value) || 0 })}
                    />
                  </label>
                </div>

                {problems.length > 0 && (
                  <ul className="rounded-xl bg-muted px-4 py-3 text-sm text-foreground">
                    {problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
                {message && (
                  <p
                    role="status"
                    className={`text-sm font-semibold ${message.tone === "ok" ? "text-foreground" : "text-destructive"}`}
                  >
                    {message.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => save({}, "Saved.")}
                    className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold"
                  >
                    <Save size={15} /> {draft.status === "published" ? "Save changes" : "Save draft"}
                  </button>
                  {draft.status === "draft" ? (
                    confirmPublish ? (
                      <span className="inline-flex flex-wrap items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm">
                        This reaches every learner. Publish?
                        <button
                          type="button"
                          disabled={busy || problems.length > 0}
                          onClick={async () => {
                            setConfirmPublish(false);
                            await save(
                              { status: "published", published_at: new Date().toISOString() },
                              "Published. Learners see it the next time their inbox refreshes.",
                            );
                          }}
                          className="rounded-full bg-foreground px-3 py-1 font-bold text-background"
                        >
                          Publish now
                        </button>
                        <button type="button" onClick={() => setConfirmPublish(false)} className="font-bold">
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || problems.length > 0}
                        onClick={() => setConfirmPublish(true)}
                        className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background disabled:opacity-50"
                      >
                        <Send size={15} /> Publish
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => save({ status: "draft", published_at: null }, "Taken back. Learners no longer see it.")}
                      className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold"
                    >
                      <EyeOff size={15} /> Unpublish
                    </button>
                  )}
                  {draft.id && draft.kind !== "welcome" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={remove}
                      className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-bold text-destructive"
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          {/* The preview, drawn by the inbox's own card */}
          <section className="grid content-start gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={LABEL}>Preview</span>
              {(["ar", "en"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    lang === l ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {l === "ar" ? "العربية" : "English"}
                </button>
              ))}
              {(["row", "detail"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    view === v ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {v === "row" ? "In the list" : "Opened"}
                </button>
              ))}
            </div>
            {preview ? (
              <InboxPreview item={preview} lang={lang} view={view} />
            ) : (
              <div className="rounded-2xl bg-[#111115] p-8 text-center text-sm text-white/60">
                The message shows here as learners will see it.
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
