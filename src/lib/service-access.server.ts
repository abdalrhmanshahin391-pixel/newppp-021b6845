// Server side of the subscribers-only rule (see service-access.ts). Every request that uses a
// service asks here first, before any lesson, book page, call or AI answer is given.
import {
  SERVICE_LOCKED_TEXT,
  planIsPaid,
  serviceAccessOf,
  type ServiceAccess,
} from "@/lib/service-access";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

const PRICE_COLUMNS = "price_cents,yearly_cents,once_cents";

/** Reads with the service client when the server has it, with the learner's own client otherwise. */
async function adminOr(userDb: Client): Promise<Client> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    // Touching a property throws at once when the server key is missing.
    void (supabaseAdmin as Client).from;
    return supabaseAdmin;
  } catch {
    return userDb;
  }
}

/**
 * Whether the signed-in learner may use the services. `userDb` is the learner's own Supabase
 * client (its token decides who is asked about). Fails closed: when nothing can be read the
 * answer is "no access", except for admins.
 */
export async function serviceAccessFor(userDb: Client, userId: string): Promise<ServiceAccess> {
  // groq_request_status() is the learner's proven plan (quota_plan_slug) or "unlimited" for admins.
  const { data: status, error } = await userDb.rpc("groq_request_status");
  let admin = Boolean(status?.unlimited);
  if (!admin && error) {
    const { data: role } = await userDb.rpc("has_role", { _user_id: userId, _role: "admin" });
    admin = Boolean(role);
  }
  if (admin) return serviceAccessOf({ admin: true, provenPlan: null, runningOffer: false });

  const db = await adminOr(userDb);
  const slug = typeof status?.plan === "string" ? status.plan : "";
  let provenPlan = null;
  if (slug) {
    const { data } = await db.from("plans").select(PRICE_COLUMNS).eq("slug", slug).maybeSingle();
    provenPlan = data ?? null;
  }

  let runningOffer = false;
  if (!planIsPaid(provenPlan)) {
    const { data: claim } = await db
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

// A "yes" is kept for a minute, so a lesson's many steps do not each ask again. A "no" is never
// kept: a learner who has just subscribed is let in on the next request.
const ALLOWED_FOR_MS = 60_000;
const allowedUntil = new Map<string, number>();

/** Whether this learner may use the services now (errors read as "no", logged). */
export async function hasServiceAccess(userDb: Client, userId: string): Promise<boolean> {
  const now = Date.now();
  if ((allowedUntil.get(userId) ?? 0) > now) return true;
  try {
    const { access } = await serviceAccessFor(userDb, userId);
    if (access) {
      if (allowedUntil.size > 5000) allowedUntil.clear();
      allowedUntil.set(userId, now + ALLOWED_FOR_MS);
    }
    return access;
  } catch (error) {
    console.error(
      "Service access could not be read",
      String((error as Error)?.message).slice(0, 200),
    );
    return false;
  }
}

/** Stops a request from a learner without a subscription (the page shows the plans). */
export async function assertServiceAccess(context: { supabase: Client; userId: string }) {
  if (!(await hasServiceAccess(context.supabase, context.userId)))
    throw new Error(SERVICE_LOCKED_TEXT);
}

/**
 * For an API route that has only the learner's token: the refusal to send back when they have no
 * subscription, or null to go ahead.
 */
export async function serviceRefusal(token: string, userId: string): Promise<Response | null> {
  const [{ createClient }, { getSupabasePublicConfig }, { SERVICE_LOCKED_CODE }] =
    await Promise.all([
      import("@supabase/supabase-js"),
      import("@/integrations/supabase/config"),
      import("@/lib/service-access"),
    ]);
  const { url, publishableKey } = getSupabasePublicConfig();
  const userDb = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (await hasServiceAccess(userDb, userId)) return null;
  return Response.json(
    { ok: false, code: SERVICE_LOCKED_CODE, message: SERVICE_LOCKED_TEXT },
    { status: 402 },
  );
}
