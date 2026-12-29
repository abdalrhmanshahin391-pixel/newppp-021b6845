// Telling the learner that their Emith requests are running out, with a top-up button (Dec 2026).
// A toast, from the two places requests are taken: a written answer (useEmithServerFn) and a board
// in a call (RitaRealtimeV3). «Low» (a fifth of the month left, bought ones counted) is said once a
// month; «used up» each time a request is turned away for it. Pure parts tested with node
// (emith-alerts.test.ts).
import { EMITH_TOP_UP_HREF } from "./emith-packs.ts";
import { toast } from "./toast.ts";
import {
  FREE_REQUESTS_USED_TEXT,
  GROQ_REQUESTS_USED_TEXT,
  givenOnce,
  groqRequestLevel,
  totalLeft,
  type GroqRequestStatus,
} from "./groq-requests.ts";

const SEEN = "uzyra:emith-low:";
const TOAST_ID = "emith-level";

const USED_TEXTS: unknown[] = [GROQ_REQUESTS_USED_TEXT, FREE_REQUESTS_USED_TEXT];

/** A reply or error from a request turned away because the learner's requests are used up. */
export function isEmithUsedUp(value: unknown): boolean {
  if (value instanceof Error) return USED_TEXTS.includes(value.message);
  if (!value || typeof value !== "object") return false;
  const reply = value as { code?: unknown; reason?: unknown; message?: unknown; error?: unknown };
  return (
    reply.code === "emith_requests_used" ||
    reply.reason === "used" ||
    USED_TEXTS.includes(reply.message) ||
    USED_TEXTS.includes(reply.error)
  );
}

/** The same refusal, of the free plan's requests (given once: a plan is the way on, not a top-up). */
export function isFreeUsedUp(value: unknown): boolean {
  const reply = (value ?? {}) as { message?: unknown; error?: unknown };
  return reply.message === FREE_REQUESTS_USED_TEXT || reply.error === FREE_REQUESTS_USED_TEXT;
}

/**
 * What the toast says; `left` is what is left of the month's and bought requests together. `free`:
 * the free plan's requests, given once: they do not come back on the 1st and top-ups are for
 * subscribers, so it points to the plans.
 */
export function emithAlertText(level: "low" | "out", left: number, ar: boolean, free = false) {
  const n = left.toLocaleString(ar ? "ar-JO" : "en-US");
  if (free)
    return level === "out"
      ? ar
        ? {
            title: "خلصت طلبات Emith المجانية تبعتك",
            description: "الكتب والدروس بتضل مفتوحة إلك. مع أي خطة بيرجع Emith يساعدك.",
            action: "شوف الخطط",
          }
        : {
            title: "Your free Emith requests are used up",
            description: "Books and lessons stay open. With any plan, Emith helps you again.",
            action: "See the plans",
          }
      : ar
        ? {
            title: `قرّبت تخلص طلبات Emith المجانية: باقيلك ${n}`,
            description: "مع أي خطة بيصير عندك طلبات كل شهر.",
            action: "شوف الخطط",
          }
        : {
            title: `Free Emith requests are running low: ${n} left`,
            description: "Any plan comes with requests every month.",
            action: "See the plans",
          };
  if (level === "out")
    return ar
      ? {
          title: "خلصت طلبات Emith تبعتك",
          description: "اشحن طلبات وكمّل، أو استنى أول الشهر.",
          action: "اشحن",
        }
      : {
          title: "Your Emith requests are used up",
          description: "Top up to carry on, or wait for the 1st.",
          action: "Top up",
        };
  return ar
    ? {
        title: `قرّبت تخلص طلبات Emith: باقيلك ${n}`,
        description: "بتقدر تشحن طلبات بأي وقت.",
        action: "اشحن",
      }
    : {
        title: `Emith requests are running low: ${n} left`,
        description: "You can top up any time.",
        action: "Top up",
      };
}

const arabicPage = () =>
  typeof document !== "undefined" && document.documentElement.lang.startsWith("ar");

function show(level: "low" | "out", left: number, free: boolean) {
  const text = emithAlertText(level, left, arabicPage(), free);
  const data = {
    id: TOAST_ID,
    description: text.description,
    duration: 10_000,
    // A new tab: a call or a book open here goes on.
    action: {
      label: text.action,
      onClick: () => void window.open(free ? "/pricing" : EMITH_TOP_UP_HREF, "_blank", "noopener"),
    },
  };
  if (level === "out") toast.error(text.title, data);
  else toast.warning(text.title, data);
}

/** A request was turned away: the requests are used up (`free`: the free plan's). */
export function alertEmithUsedUp(free = false) {
  show("out", 0, free);
}

/** After requests were taken: warn once a month when a fifth or less is left. */
export function alertEmithLow(status: GroqRequestStatus | undefined) {
  if (!status || groqRequestLevel(status) !== "low") return;
  const key = `${SEEN}${status.period || "now"}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    // Storage blocked (a private window): warn anyway.
  }
  show("low", totalLeft(status) ?? 0, givenOnce(status));
}
