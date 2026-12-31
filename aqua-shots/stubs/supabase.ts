// No database here: every question gets an empty answer.
const done = { data: null, error: null, count: 0 };
const chain: any = new Proxy(function () {}, {
  get: (_t, k) => (k === "then" ? (ok: any) => Promise.resolve(done).then(ok) : chain),
  apply: () => chain,
});
// The sample student agreed to the content terms before, unless the picture is of the question itself.
const asked = new URLSearchParams(location.search).has("ask");
const agreed: any = new Proxy(function () {}, {
  get: (_t, k) =>
    k === "then" ? (ok: any) => Promise.resolve({ data: [{ user_id: "sample" }], error: null }).then(ok) : agreed,
  apply: () => agreed,
});
export const supabase: any = {
  from: (t: string) => (t === "content_consents" && !asked ? agreed : chain),
  rpc: () => chain,
  auth: {
    getSession: async () => ({ data: { session: null } }),
    getUser: async () => ({ data: { user: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({}),
  },
  storage: { from: () => chain },
  channel: () => chain,
  removeChannel: () => {},
};
