// No database here: every question gets an empty answer.
const done = { data: null, error: null, count: 0 };
const chain: any = new Proxy(function () {}, {
  get: (_t, k) => (k === "then" ? (ok: any) => Promise.resolve(done).then(ok) : chain),
  apply: () => chain,
});
export const supabase: any = {
  from: () => chain,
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
