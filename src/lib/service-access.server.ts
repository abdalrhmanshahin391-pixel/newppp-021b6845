// Server side of the rule on who may use the services (see service-access.ts). Every request that uses a
// service asks here first, before any lesson, book page, call or AI answer is given.
import { SERVICE_LOCKED_TEXT, type ServiceAccess } from "@/lib/service-access";
import { readServiceAccess, type AnyClient } from "@/lib/service-access.read";

type Client = AnyClient;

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
  return readServiceAccess(userDb, userId, await adminOr(userDb));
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

/**
 * Whether this learner is an admin, on a proven paid plan or on a running offer. For what only they
 * have: tools that ask a model outside Emith's own are theirs uncounted, and take Emith requests
 * from everyone else (startPlanlessMeter). Errors read as "no": the tool still works, counted.
 */
export async function isSubscriber(userDb: Client, userId: string): Promise<boolean> {
  try {
    const { admin, paid } = await serviceAccessFor(userDb, userId);
    return admin || paid === true;
  } catch (error) {
    console.error("The plan could not be read", String((error as Error)?.message).slice(0, 200));
    return false;
  }
}

/** Stops a request from a learner the services are closed to (the page shows the plans). */
export async function assertServiceAccess(context: { supabase: Client; userId: string }) {
  if (!(await hasServiceAccess(context.supabase, context.userId)))
    throw new Error(SERVICE_LOCKED_TEXT);
}

/** The learner's own client, for an API route that has only their token. */
export async function learnerClient(token: string): Promise<Client> {
  const [{ createClient }, { getSupabasePublicConfig }] = await Promise.all([
    import("@supabase/supabase-js"),
    import("@/integrations/supabase/config"),
  ]);
  const { url, publishableKey } = getSupabasePublicConfig();
  return createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * For an API route that has only the learner's token: the refusal to send back when they have no
 * subscription, or null to go ahead.
 */
export async function serviceRefusal(token: string, userId: string): Promise<Response | null> {
  const [userDb, { SERVICE_LOCKED_CODE }] = await Promise.all([
    learnerClient(token),
    import("@/lib/service-access"),
  ]);
  if (await hasServiceAccess(userDb, userId)) return null;
  return Response.json(
    { ok: false, code: SERVICE_LOCKED_CODE, message: SERVICE_LOCKED_TEXT },
    { status: 402 },
  );
}
