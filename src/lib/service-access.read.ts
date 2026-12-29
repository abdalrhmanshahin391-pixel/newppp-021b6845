// Reads whether a signed-in learner may use the services, with any Supabase client: the learner's
// own (in the browser, and on the server when no service key is set) or the service client.
// Shared by the server checks (service-access.server.ts) and the page (useServiceAccess), so both
// read the same facts. Once the SQL rule (service_access) is in, my_service_access() answers in
// one call; before that, the same facts are read one by one.
import { isAdminStatus } from "@/lib/groq-requests";
import { planIsPaid, serviceAccessOf, type ServiceAccess } from "@/lib/service-access";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClient = any;

/**
 * `userDb` is the learner's own client (its token decides who is asked about); `readDb` reads the
 * plan and the offers (the service client on the server, the same client in the browser).
 */
export async function readServiceAccess(
  userDb: AnyClient,
  userId: string,
  readDb: AnyClient = userDb,
): Promise<ServiceAccess> {
  // groq_request_status() is the learner's proven plan (quota_plan_slug) or "admin" for admins.
  const { data: status, error } = await userDb.rpc("groq_request_status");
  let admin = isAdminStatus(status);
  if (!admin && error) {
    const { data: role } = await userDb.rpc("has_role", { _user_id: userId, _role: "admin" });
    admin = Boolean(role);
  }
  if (admin) return serviceAccessOf({ admin: true, provenPlan: null, runningOffer: false });
  if (error) throw new Error(`plan status: ${String(error.message ?? error)}`.slice(0, 200));

  const slug = typeof status?.plan === "string" ? status.plan : "";
  let provenPlan = null;
  if (slug) {
    const { data } = await readDb
      .from("plans")
      // Every column: naming services_open would fail before 20261228010000 adds it.
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    provenPlan = data ?? null;
  }

  let runningOffer = false;
  if (!planIsPaid(provenPlan)) {
    const { data: claim } = await readDb
      .from("toolkit_claims")
      .select("id")
      .eq("user_id", userId)
      .not("offer_id", "is", null)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .limit(1)
      .maybeSingle();
    runningOffer = Boolean(claim);
  }
  return serviceAccessOf({ admin, provenPlan, runningOffer });
}

/** In the browser: the one-call answer when the SQL rule is in, the facts one by one otherwise. */
export async function readMyServiceAccess(db: AnyClient, userId: string): Promise<ServiceAccess> {
  const { data, error } = await db.rpc("my_service_access");
  if (!error && typeof data === "boolean") return { access: data, admin: false, paid: null };
  return readServiceAccess(db, userId);
}
