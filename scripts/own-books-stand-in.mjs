// A stand-in for the database's address, for scripts/check-own-books.mjs only: answers the few
// requests the reader makes, from a small made-up library, so nothing reaches the real project.
// Loaded into the site's server with `node --import` (its fetch is replaced for that one host) and
// used by the check for the browser's own requests.
const DAY = 24 * 3600;
export const HOST = /(\.supabase\.co|-prod\.lovable\.cloud)$/;
export const BOOKS = {
  locked: "11111111-1111-4111-8111-111111111111",
  open: "22222222-2222-4222-8222-222222222222",
  // A French story book: a file of the site itself, for subscribers like every library book.
  french: "44444444-4444-4444-8444-444444444444",
  // And a Spanish one.
  spanish: "55555555-5555-4555-8555-555555555555",
  // And an Armenian one.
  armenian: "66666666-6666-4666-8666-666666666666",
  // And a Japanese one.
  japanese: "77777777-7777-4777-8777-777777777777",
  // And a Korean one.
  korean: "88888888-8888-4888-8888-888888888888",
};
/** Who may do what: «buyer» bought the locked book and has no plan; «subscriber» has a plan. */
export const USERS = {
  buyer: "aaaaaaaa-0000-4000-8000-000000000001",
  subscriber: "aaaaaaaa-0000-4000-8000-000000000002",
};
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
export const tokenOf = (id) =>
  `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now() / 1000) + DAY })}.${"x".repeat(43)}`;
export const userRow = (id) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email: "reader@example.com",
  email_confirmed_at: "2026-12-01T00:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2026-12-01T00:00:00Z",
});
const book = (id, slug, title, alt) => ({
  id,
  title,
  alt_title: alt,
  author: "Uzywa",
  description: "",
  level: "A2",
  language: "de",
  pages: 71,
  status: "published",
  published: true,
  cover_path: `/book-covers/${slug}.webp`,
  file_path: `/starter-books/${slug}.pdf`,
  page_count: null,
  prepared_at: null,
});
const ROWS = [
  book(BOOKS.locked, "de-woerter-alltag", "Wörter für jeden Tag", "معاني الحياة اليومية بالألماني"),
  book(BOOKS.open, "de-woerter-arbeit", "Wörter für die Arbeit", "معاني الشغل والعمل بالألماني"),
];
const LIBRARY = [
  ...ROWS,
  {
    ...book(BOOKS.french, "fr-le-marche-du-samedi", "Le marché du samedi", "سوق يوم السبت"),
    language: "fr",
    level: "A1",
    pages: 9,
  },
  {
    ...book(BOOKS.spanish, "es-un-gato-en-la-maleta", "Un gato en la maleta", "قطة بالشنطة"),
    language: "es",
    level: "A1",
    pages: 10,
  },
  {
    ...book(BOOKS.armenian, "hy-katun-shukayum", "Կատուն շուկայում", "القطة بالسوق"),
    language: "hy",
    level: "A1",
    pages: 9,
  },
  {
    ...book(BOOKS.japanese, "ja-konbini-no-neko", "コンビニの猫", "قطة الدكان"),
    language: "ja",
    level: "A1",
    pages: 14,
  },
  {
    ...book(BOOKS.korean, "ko-tteokbokki", "하나도 안 매워요!", "مش حرّة أبداً!"),
    language: "ko",
    level: "A1",
    pages: 10,
  },
];

function whoIs(headers) {
  const token = (headers.get("authorization") ?? "").replace(/^Bearer /, "");
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub ?? null;
  } catch {
    return null;
  }
}

/** The answer to one request: { status, body }. */
export function answer(address, headers, sent) {
  const url = new URL(address);
  const user = whoIs(headers);
  const path = url.pathname;
  if (path === "/auth/v1/user")
    return user ? { status: 200, body: userRow(user) } : { status: 401, body: { code: 401 } };
  if (path.startsWith("/auth/v1/")) return { status: 404, body: { code: 404 } };
  const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path)?.[1];
  const bought = (id) => user === USERS.buyer && id === BOOKS.locked;
  if (rpc === "my_service_access") return { status: 200, body: user === USERS.subscriber };
  if (rpc === "my_book_state") {
    const id = JSON.parse(sent || "{}").p_book;
    const state = bought(id)
      ? "open"
      : id === BOOKS.locked
        ? "buy"
        : user === USERS.subscriber
          ? "open"
          : "subscribe";
    return { status: 200, body: state };
  }
  if (rpc === "book_store")
    return {
      status: 200,
      body: ROWS.map((row, i) => ({
        slug: ["woerter_alltag", "woerter_arbeit"][i],
        price_cents: i ? null : 900,
        currency: "USD",
        locked: !i,
        owned: bought(row.id),
        book: row,
      })),
    };
  if (rpc)
    return { status: 404, body: { code: "PGRST202", message: "Could not find the function" } };
  if (path === "/rest/v1/books") {
    const id = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
    const rows = LIBRARY.filter((row) => !id || row.id === id);
    const one = (headers.get("accept") ?? "").includes("vnd.pgrst.object");
    return { status: 200, body: one ? rows[0] : rows };
  }
  return { status: 200, body: [] };
}

// Inside the site's server: only the database's host is answered here, everything else is refused.
if (process.env.OWN_BOOKS_STAND_IN) {
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const address = String(request ? request.url : input);
    if (!/^https?:/.test(address) || /^http:\/\/(127\.0\.0\.1|localhost)/.test(address))
      return real(input, init);
    if (!HOST.test(new URL(address).hostname)) throw new Error("offline check: " + address);
    const headers = new Headers(init?.headers ?? request?.headers);
    const sent = typeof init?.body === "string" ? init.body : "";
    const { status, body } = answer(address, headers, sent);
    return Response.json(body ?? null, { status });
  };
}
