import { Link } from "@tanstack/react-router";
import { CalendarDays, Clock, Crown, Gift, MessagesSquare, RotateCw, Sparkles } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import {
  subscriptionLabel,
  settingsDate,
  settingsText as t,
  type SettingsLang,
} from "@/lib/settings";

import type { SettingsData } from "./settings-data";
import { useVoiceTime } from "@/hooks/useVoiceTime";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useEmithTopUp } from "@/hooks/useUsageOffers";
import { boughtLeft, givenOnce, groqRequestLevel } from "@/lib/groq-requests";
import { packFeeParts, packPrice } from "@/lib/emith-packs";
import { voiceTimeLabel } from "@/lib/free-talk-time";
import { hoursWords } from "@/lib/call-time-packs";

/** "ساعة", "ساعتين", "3 ساعات", "30 دقيقة" for the extra call time line. */
function arabicHours(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} دقيقة`;
  const hours = h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  return m ? `${hours} و${m} دقيقة` : hours;
}
import { SettingsFailure, SettingsGroup, SettingsLoading, SettingsRow } from "./SettingsControls";

export function PlanSettings({
  lang,
  query,
  subscription,
}: {
  lang: SettingsLang;
  query: SettingsData["plan"];
  subscription: SettingsData["subscription"];
}) {
  const site = useSiteSettings();
  const data = query.data;
  if (!data && query.isError)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  if (!data) return <SettingsLoading lang={lang} />;
  if (!data.plan) return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  const plan = data.plan;
  const renewal = settingsDate(subscription.data?.current_period_end, lang);
  const expires = settingsDate(data.offer_expires_at, lang);
  const offerActive = !!expires && Date.parse(data.offer_expires_at!) > Date.now();
  const sub = subscription.data;
  const extra = plan as typeof plan & {
    currency?: string | null;
    max_emith_requests?: number | null;
    emith_period?: "monthly" | "lifetime" | null;
  };
  const free = plan.price_cents === 0;
  const lifetime = plan.billing_kind === "lifetime";
  const priceCents = lifetime ? (plan.once_cents ?? plan.price_cents) : plan.price_cents;
  const price = free
    ? t(lang, "Free", "مجانية")
    : `${new Intl.NumberFormat(lang === "ar" ? "ar-JO" : "en-US", {
        style: "currency",
        currency: extra.currency || "USD",
        minimumFractionDigits: priceCents % 100 === 0 ? 0 : 2,
      }).format(priceCents / 100)}${
        lifetime
          ? ""
          : (plan.billing_months ?? 1) > 1
            ? t(lang, ` / ${plan.billing_months} months`, ` / كل ${plan.billing_months} شهور`)
            : t(lang, " / month", " / شهريًا")
      }`;
  const ended = sub?.status === "canceled" || sub?.status === "paused";
  const state: "free" | "active" | "stopping" | "attention" | "ended" = free
    ? "free"
    : ended
      ? "ended"
      : sub?.status === "past_due"
        ? "attention"
        : sub?.cancel_at_period_end
          ? "stopping"
          : "active";
  const minutes = Math.round((plan.free_talk_seconds ?? 0) / 60);
  const number = (n: number) => n.toLocaleString(lang === "ar" ? "ar-JO" : "en-US");
  // What the plan gives, in a few words beside its price.
  const gives: string[] = [];
  if (minutes > 0)
    gives.push(
      plan.free_talk_period === "daily"
        ? t(
            lang,
            `${number(minutes)} min of calls a day`,
            `${number(minutes)} دقيقة مكالمات باليوم`,
          )
        : plan.free_talk_period === "lifetime"
          ? t(
              lang,
              `${number(minutes)} min of calls to try`,
              `${number(minutes)} دقيقة مكالمات للتجربة`,
            )
          : t(
              lang,
              `${number(minutes)} min of calls a month`,
              `${number(minutes)} دقيقة مكالمات بالشهر`,
            ),
    );
  if (typeof extra.max_emith_requests === "number")
    gives.push(
      extra.emith_period === "lifetime"
        ? t(
            lang,
            `${number(extra.max_emith_requests)} Emith requests to try`,
            `${number(extra.max_emith_requests)} طلب من Emith للتجربة`,
          )
        : t(
            lang,
            `${number(extra.max_emith_requests)} Emith requests a month`,
            `${number(extra.max_emith_requests)} طلب من Emith بالشهر`,
          ),
    );
  return (
    <SettingsGroup title={t(lang, "Your plan", "خطتك")}>
      <SettingsRow
        icon={Crown}
        label={
          <>
            <span dir="auto">{plan.name}</span>
            <span className="set-badge" data-state={state}>
              {state === "free"
                ? t(lang, "Free plan", "الخطة المجانية")
                : subscription.isPending
                  ? "…"
                  : subscriptionLabel(sub, lang)}
            </span>
          </>
        }
        value={[price, ...gives].join(" · ")}
        link={{ to: "/pricing" }}
        end={
          <span className="set-row-go">
            {free ? t(lang, "Upgrade", "رقّي خطتك") : t(lang, "Change plan", "غيّر الخطة")}
          </span>
        }
      />
      {subscription.isError ? (
        <SettingsFailure lang={lang} onRetry={() => void subscription.refetch()} />
      ) : subscription.isPending ? (
        <SettingsLoading lang={lang} />
      ) : (
        !free && (
          <SettingsRow
            icon={CalendarDays}
            label={
              lifetime
                ? t(lang, "One-time purchase", "شراء لمرة واحدة")
                : ended
                  ? t(lang, "Billing period ends", "نهاية فترة الاشتراك")
                  : sub?.cancel_at_period_end
                    ? t(lang, "Access until", "الوصول متاح حتى")
                    : t(lang, "Next renewal", "التجديد القادم")
            }
            value={
              lifetime
                ? t(lang, "No renewal", "بدون تجديد")
                : !renewal
                  ? t(lang, "Date not available", "التاريخ غير متاح")
                  : ended || sub?.cancel_at_period_end
                    ? renewal
                    : t(
                        lang,
                        `${renewal}. We charge ${price} to your card then, unless you cancel before.`,
                        `${renewal}. بنخصم ${price} من بطاقتك وقتها، إلا إذا ألغيت قبلها.`,
                      )
            }
          />
        )
      )}
      {data.offer_name && (
        <SettingsRow
          icon={Gift}
          label={t(lang, "Your offer", "العرض على حسابك")}
          value={
            <>
              <span dir="auto">{data.offer_name}</span>
              {" · "}
              {offerActive
                ? t(lang, `Available until ${expires}`, `متاح حتى ${expires}`)
                : expires
                  ? t(lang, "This offer has ended.", "انتهت مدة هذا العرض.")
                  : t(lang, "Expiry date not available.", "تاريخ الانتهاء غير متاح.")}
            </>
          }
          link={site.offers_page_enabled ? { to: "/offers" } : undefined}
        />
      )}
    </SettingsGroup>
  );
}

/**
 * What is left of the plan's two allowances, as of this page load: call time (calls and the
 * whiteboard's voice) and this month's Emith requests (written answers), with the Emith top-up.
 */
export function UsageSettings({ lang }: { lang: SettingsLang }) {
  const voice = useVoiceTime();
  const requests = useGroqRequests();
  const refreshing = voice.isFetching || requests.isFetching;
  const format = (number: number) =>
    new Intl.NumberFormat(lang === "ar" ? "ar-JO" : "en-GB", { maximumFractionDigits: 0 }).format(
      number,
    );
  const r = requests.data;
  const capped = !!r && !r.unlimited && r.limit !== null && r.left !== null;
  const noTime = !!voice.data && !voice.data.unlimited && !voice.data.limitSeconds;
  // Extra call time bought on top of the plan (used after the plan's own minutes).
  const extraTime = Math.max(0, Number(voice.data?.boughtSeconds ?? 0) || 0);
  const renews = (date: string) =>
    `${t(lang, "Renews", "بتتجدد")} ${settingsDate(date, lang) ?? ""}`;
  return (
    <SettingsGroup
      id="settings-usage"
      title={t(lang, "What’s left", "شو ضايل")}
      action={
        <button
          type="button"
          className="set-group-action"
          disabled={refreshing}
          onClick={() => {
            void voice.refetch();
            void requests.refetch();
          }}
        >
          <RotateCw size={15} aria-hidden="true" />
          {refreshing
            ? t(lang, "Refreshing…", "جاري التحديث…")
            : t(lang, "Refresh balance", "تحديث الرصيد")}
        </button>
      }
      note={t(
        lang,
        "With your extra packs counted in. This is not a billing statement.",
        "محسوبة معها الباقات الإضافية. هاي مش فاتورة.",
      )}
    >
      <SettingsRow
        icon={Clock}
        label={t(lang, "Call time", "وقت المكالمات")}
        value={[
          t(
            lang,
            "Calls and the whiteboard’s voice share it",
            "المكالمات وصوت السبورة بياخدوا منه",
          ),
          voice.data?.resetsAt && !noTime && renews(voice.data.resetsAt),
          voice.data?.period === "lifetime" &&
            !noTime &&
            t(lang, "Free, once per account", "مجانًا، مرة لكل حساب"),
          extraTime > 0 &&
            t(
              lang,
              `${hoursWords(extraTime)} of extra time`,
              `${arabicHours(extraTime)} وقت إضافي`,
            ),
        ]
          .filter(Boolean)
          .join(" · ")}
        end={
          <b className="set-figure" dir="ltr">
            {voice.isError
              ? t(lang, "Not available", "غير متاح")
              : voice.seconds === undefined
                ? "…"
                : noTime
                  ? t(lang, "Not in your plan", "مش ضمن خطتك")
                  : voiceTimeLabel(voice.seconds)}
          </b>
        }
      />
      <SettingsRow
        icon={MessagesSquare}
        label={t(lang, "Emith requests", "طلبات Emith")}
        value={
          capped
            ? [
                t(lang, `${format(r.used ?? 0)} used`, `${format(r.used ?? 0)} مستخدم`),
                givenOnce(r)
                  ? t(
                      lang,
                      `${format(r.limit!)} free, once`,
                      `${format(r.limit!)} مجانًا، مرة وحدة`,
                    )
                  : t(lang, `${format(r.limit!)} a month`, `${format(r.limit!)} بالشهر`),
                boughtLeft(r) > 0 &&
                  t(
                    lang,
                    `${format(boughtLeft(r))} from top-ups`,
                    `${format(boughtLeft(r))} مشحونة`,
                  ),
                r.resetsAt && renews(r.resetsAt),
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        end={
          <b className="set-figure">
            {requests.isError
              ? t(lang, "Not available", "غير متاح")
              : !r
                ? "…"
                : !capped
                  ? t(lang, "Unlimited", "غير محدود")
                  : t(lang, `${format(r.left!)} left`, `${format(r.left!)} باقي`)}
          </b>
        }
      >
        {capped && r.limit! > 0 && (
          <div
            className="settings-meter"
            role="progressbar"
            aria-label={t(lang, "Emith requests", "طلبات Emith")}
            aria-valuemin={0}
            aria-valuemax={r.limit!}
            aria-valuenow={Math.min(r.used ?? 0, r.limit!)}
          >
            <span
              style={{ width: `${Math.min(100, ((r.used ?? 0) / Math.max(1, r.limit!)) * 100)}%` }}
            />
          </div>
        )}
      </SettingsRow>
      <EmithTopUpRow lang={lang} />
    </SettingsGroup>
  );
}

/**
 * Emith top-ups on the plan page: what is left (the month's and bought ones), a warning at a fifth
 * left, and the button. Top-ups are for subscribers; a free plan is pointed to the plans. Hidden for
 * unlimited accounts and while no top-up is on sale.
 */
function EmithTopUpRow({ lang }: { lang: SettingsLang }) {
  const requests = useGroqRequests();
  // Whether this learner may buy one is the server's answer (a paid plan or an admin).
  const { pack, packs, canBuy: paid } = useEmithTopUp();
  const r = requests.data;
  if (!pack || !r || r.unlimited || r.limit === null || r.left === null) return null;
  const format = (n: number) => n.toLocaleString(lang === "ar" ? "ar-JO" : "en-US");
  const list = (en: boolean) =>
    packs.map((p) => `${format(p.requests)} ${en ? "for " : "بـ"}${packPrice(p)}`);
  const fee = packFeeParts(pack)?.fee;
  const level = groqRequestLevel(r);
  return (
    <SettingsRow
      icon={Sparkles}
      label={t(lang, "Emith top-up", "شحن طلبات Emith")}
      value={
        <>
          {level !== "ok" && (
            <span className="settings-danger-text">
              {level === "out"
                ? t(lang, "Your Emith requests are used up. ", "خلصت طلبات Emith تبعتك. ")
                : t(
                    lang,
                    "You’re running low on Emith requests. ",
                    "قرّبت تخلص طلبات Emith تبعتك. ",
                  )}
            </span>
          )}
          {paid
            ? t(
                lang,
                `${list(true).join(", ")}${fee ? ` (${fee} service fee included)` : ""}. Used after your monthly ones; they don’t expire while you’re subscribed.`,
                `${list(false).join("، ")}${fee ? ` (شامل ${fee} رسوم خدمة)` : ""}. بتنصرف بعد طلبات الشهر وما بتنتهي طول ما اشتراكك شغال.`,
              )
            : t(
                lang,
                "Top-ups are for subscribers. See the plans.",
                "الشحن للمشتركين بس. شوف الخطط.",
              )}
        </>
      }
      link={paid ? { to: "/checkout", search: { pack: pack.slug } as never } : { to: "/pricing" }}
      end={paid && <span className="set-row-go">{t(lang, "Top up", "اشحن")}</span>}
    />
  );
}
