import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import {
  subscriptionLabel,
  settingsDate,
  settingsText as t,
  SETTINGS_METERS,
  settingsAllowance,
  type SettingsLang,
} from "@/lib/settings";

import type { SettingsData } from "./settings-data";
import { useVoiceTime } from "@/hooks/useVoiceTime";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useEmithTopUp } from "@/hooks/useUsageOffers";
import { boughtLeft, groqRequestLevel } from "@/lib/groq-requests";
import { packPrice } from "@/lib/emith-packs";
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
import { SettingsFailure, SettingsLoading, SettingsNotice, SettingsRow } from "./SettingsControls";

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
  const figures: { value: string; label: string }[] = [];
  if (minutes > 0)
    figures.push({
      value: t(lang, `${number(minutes)} min`, `${number(minutes)} دقيقة`),
      label:
        plan.free_talk_period === "daily"
          ? t(lang, "of calls with Uzywa every day", "مكالمات مع يوزيوا كل يوم")
          : plan.free_talk_period === "lifetime"
            ? t(lang, "of calls to try Uzywa", "مكالمات لتجربة يوزيوا")
            : t(lang, "of calls a month", "مكالمات بالشهر"),
    });
  if (typeof extra.max_emith_requests === "number")
    figures.push({
      value: number(extra.max_emith_requests),
      label: t(lang, "Emith requests a month", "طلب من Emith بالشهر"),
    });
  return (
    <>
      <section className="settings-plan-card" aria-label={t(lang, "Your plan", "خطتك")}>
        <div className="settings-plan-card-top">
          <div>
            <span className="settings-hint">{t(lang, "Your current plan", "خطتك الحالية")}</span>
            <h3>{plan.name}</h3>
            <p className="settings-plan-price" dir="auto">
              {price}
            </p>
          </div>
          <span className="settings-status" data-state={state}>
            {state === "free"
              ? t(lang, "Free plan", "الخطة المجانية")
              : subscription.isPending
                ? "…"
                : subscriptionLabel(sub, lang)}
          </span>
        </div>
        {figures.length > 0 && (
          <ul className="settings-plan-figures">
            {figures.map((f) => (
              <li key={f.label}>
                <b>{f.value}</b>
                <span>{f.label}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="settings-plan-actions">
          <Link to="/pricing" className="settings-button settings-button-primary">
            {free
              ? t(lang, "Upgrade your plan", "رقّي خطتك")
              : t(lang, "Change plan", "غيّر الخطة")}
          </Link>
          {!free && (
            <Link
              to="/settings"
              search={{ section: "billing" }}
              className="settings-button settings-button-secondary"
            >
              {t(lang, "Billing & invoices", "الدفع والفواتير")}
            </Link>
          )}
          <Link to="/pricing" className="settings-text-link">
            {t(lang, "Explore plans & packs", "استعراض الخطط والباقات")}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
      {subscription.isError ? (
        <SettingsFailure lang={lang} onRetry={() => void subscription.refetch()} />
      ) : subscription.isPending ? (
        <SettingsLoading lang={lang} />
      ) : (
        <SettingsRow
          label={
            ended
              ? t(lang, "Billing period ends", "نهاية فترة الاشتراك")
              : sub?.cancel_at_period_end
                ? t(lang, "Access until", "الوصول متاح حتى")
                : t(lang, "Next renewal", "التجديد القادم")
          }
          hint={
            !free && !lifetime && !ended && !sub?.cancel_at_period_end && renewal
              ? t(
                  lang,
                  `We charge ${price} to your card on this date unless you cancel before then.`,
                  `بنخصم ${price} من بطاقتك بهاد التاريخ، إلا إذا ألغيت الاشتراك قبلها.`,
                )
              : undefined
          }
        >
          <p>
            {renewal ??
              (free
                ? t(lang, "Free plan · no renewal", "خطة مجانية · بدون تجديد")
                : lifetime
                  ? t(lang, "One-time purchase", "شراء لمرة واحدة")
                  : t(lang, "Date not available", "التاريخ غير متاح"))}
          </p>
        </SettingsRow>
      )}
      <EmithTopUpRow lang={lang} />
      <SettingsRow label={t(lang, "Allowances", "رصيد الخدمات")}>
        <Link to="/settings" search={{ section: "usage" }} className="settings-text-link">
          {t(lang, "See what is left this month", "شوف شو ضايل هالشهر")}
        </Link>
      </SettingsRow>
      {data.offer_name && (
        <SettingsRow label={t(lang, "Your offer", "العرض على حسابك")}>
          <p dir="auto">{data.offer_name}</p>
          <p className="settings-hint">
            {offerActive
              ? t(lang, `Available until ${expires}`, `متاح حتى ${expires}`)
              : expires
                ? t(lang, "This offer has ended.", "انتهت مدة هذا العرض.")
                : t(lang, "Expiry date not available.", "تاريخ الانتهاء غير متاح.")}
          </p>
          {site.offers_page_enabled && (
            <Link to="/offers" className="settings-text-link">
              {t(lang, "View offers", "عرض العروض")}
            </Link>
          )}
        </SettingsRow>
      )}
      <SettingsRow
        label={t(lang, "Manage subscription", "إدارة الاشتراك")}
        hint={t(
          lang,
          "Change or remove your card, cancel or resume your subscription, and download invoices.",
          "غيّر بطاقتك أو احذفها، ألغِ اشتراكك أو رجّعه، ونزّل فواتيرك.",
        )}
      >
        <Link to="/settings" search={{ section: "billing" }} className="settings-text-link">
          {t(lang, "Manage billing", "إدارة الدفع والفواتير")}
        </Link>
      </SettingsRow>
    </>
  );
}
export function UsageSettings({
  lang,
  query,
}: {
  lang: SettingsLang;
  query: SettingsData["plan"];
}) {
  const data = query.data;
  if (!data && query.isError)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  if (!data) return <SettingsLoading lang={lang} />;
  const format = (number: number) =>
    new Intl.NumberFormat(lang === "ar" ? "ar-JO" : "en-GB", { maximumFractionDigits: 0 }).format(
      number,
    );
  if (!data.plan || !data.usage)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  return (
    <>
      <p className="settings-section-note">
        {t(
          lang,
          "These are your account’s current allowances, including additional packs. They are not a billing statement.",
          "هذه حدود الخدمات الفعلية على حسابك، وتشمل رصيد الباقات الإضافية.",
        )}
      </p>
      {query.isError && (
        <SettingsNotice kind="error">
          {t(
            lang,
            "Couldn’t refresh. Your last loaded balance is shown.",
            "تعذّر التحديث. المعروض هو آخر رصيد تم تحميله.",
          )}
        </SettingsNotice>
      )}
      <div className="settings-usage-list">
        <PlanAllowances lang={lang} format={format} />
        {SETTINGS_METERS.map((meter) => {
          const balance = settingsAllowance(data, meter);
          return (
            <div key={meter.key} className="settings-usage-row">
              <div className="settings-usage-heading">
                <h3>{t(lang, meter.en, meter.ar)}</h3>
                <span>
                  {balance.total === null
                    ? t(lang, "Unlimited", "غير محدود")
                    : balance.total === undefined
                      ? t(lang, "Not available", "غير متاح")
                      : t(
                          lang,
                          `${format(balance.left!)} remaining`,
                          `${format(balance.left!)} متبقي`,
                        )}
                </span>
              </div>
              {balance.total !== null && balance.total !== undefined && balance.total > 0 && (
                <div
                  className="settings-meter"
                  role="progressbar"
                  aria-label={t(lang, meter.en, meter.ar)}
                  aria-valuemin={0}
                  aria-valuemax={balance.total}
                  aria-valuenow={Math.min(balance.used, balance.total)}
                  aria-valuetext={t(
                    lang,
                    `${format(balance.used)} used of ${format(balance.total)}`,
                    `${format(balance.used)} مستخدم من ${format(balance.total)}`,
                  )}
                >
                  <span style={{ width: `${balance.percent}%` }} />
                </div>
              )}
              <p className="settings-hint">
                {t(lang, `${format(balance.used)} used`, `${format(balance.used)} مستخدم`)}
                {balance.total !== null &&
                  balance.total !== undefined &&
                  ` · ${t(lang, `${format(balance.total)} total`, `${format(balance.total)} إجمالي`)}`}
                {balance.extra > 0 &&
                  ` · ${t(lang, `${format(balance.extra)} from extra packs`, `${format(balance.extra)} من الباقات الإضافية`)}`}
              </p>
            </div>
          );
        })}
      </div>
      <div className="settings-actions">
        <button
          type="button"
          className="settings-button settings-button-secondary"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching
            ? t(lang, "Refreshing…", "جاري التحديث…")
            : t(lang, "Refresh balance", "تحديث الرصيد")}
        </button>
        <Link to="/pricing" className="settings-text-link">
          {t(lang, "Explore extra packs", "استعراض الباقات الإضافية")}
        </Link>
      </div>
    </>
  );
}

/**
 * The plan's two allowances, as of this page load: call time (calls and the whiteboard's voice)
 * and this month's Emith requests (written answers).
 */
function PlanAllowances({
  lang,
  format,
}: {
  lang: SettingsLang;
  format: (number: number) => string;
}) {
  const voice = useVoiceTime();
  const requests = useGroqRequests();
  const r = requests.data;
  const capped = !!r && !r.unlimited && r.limit !== null && r.left !== null;
  const noTime = !!voice.data && !voice.data.unlimited && !voice.data.limitSeconds;
  // Extra call time bought on top of the plan (used after the plan's own minutes).
  const extraTime = Math.max(0, Number(voice.data?.boughtSeconds ?? 0) || 0);
  return (
    <>
      <div className="settings-usage-row">
        <div className="settings-usage-heading">
          <h3>{t(lang, "Call time", "وقت المكالمات")}</h3>
          <span dir="ltr">
            {voice.isError
              ? t(lang, "Not available", "غير متاح")
              : voice.seconds === undefined
                ? "…"
                : noTime
                  ? t(lang, "Not in your plan", "مش ضمن خطتك")
                  : voiceTimeLabel(voice.seconds)}
          </span>
        </div>
        <p className="settings-hint">
          {t(
            lang,
            "Calls and the whiteboard's voice share this time.",
            "المكالمات وصوت السبورة بياخدوا من نفس الوقت.",
          )}
          {voice.data?.resetsAt &&
            !noTime &&
            ` · ${t(lang, "Renews", "يتجدد")} ${settingsDate(voice.data.resetsAt, lang)}`}
          {extraTime > 0 &&
            ` · ${t(lang, `${hoursWords(extraTime)} of extra time`, `${arabicHours(extraTime)} وقت إضافي`)}`}
        </p>
      </div>
      <div className="settings-usage-row">
        <div className="settings-usage-heading">
          <h3>{t(lang, "Emith requests", "طلبات Emith")}</h3>
          <span>
            {requests.isError
              ? t(lang, "Not available", "غير متاح")
              : !r
                ? "…"
                : !capped
                  ? t(lang, "Unlimited", "غير محدود")
                  : t(lang, `${format(r.left!)} remaining`, `${format(r.left!)} متبقي`)}
          </span>
        </div>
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
        {capped && (
          <p className="settings-hint">
            {t(lang, `${format(r.used ?? 0)} used`, `${format(r.used ?? 0)} مستخدم`)} ·{" "}
            {t(lang, `${format(r.limit!)} a month`, `${format(r.limit!)} بالشهر`)}
            {boughtLeft(r) > 0 &&
              ` · ${t(lang, `${format(boughtLeft(r))} from top-ups`, `${format(boughtLeft(r))} مشحونة`)}`}
            {r.resetsAt && ` · ${t(lang, "Renews", "بتتجدد")} ${settingsDate(r.resetsAt, lang)}`}
          </p>
        )}
      </div>
    </>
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
  const { pack, canBuy: paid } = useEmithTopUp();
  const r = requests.data;
  if (!pack || !r || r.unlimited || r.limit === null || r.left === null) return null;
  const format = (n: number) => n.toLocaleString(lang === "ar" ? "ar-JO" : "en-US");
  const price = packPrice(pack);
  const level = groqRequestLevel(r);
  const bought = boughtLeft(r);
  return (
    <SettingsRow
      label={t(lang, "Emith top-up", "شحن طلبات Emith")}
      hint={t(
        lang,
        `${price} for every ${format(pack.requests)} Emith requests, as many as you need and as often as you like. Used after your monthly ones; they don't expire while you're subscribed.`,
        `كل ${format(pack.requests)} طلب Emith بـ${price}، قد ما بدك وكل ما بدك. بتنصرف بعد طلبات الشهر وما بتنتهي طول ما اشتراكك شغال.`,
      )}
    >
      <p>
        {t(lang, `${format(r.left)} left this month`, `${format(r.left)} باقية هالشهر`)}
        {bought > 0 &&
          ` · ${t(lang, `${format(bought)} from top-ups`, `${format(bought)} مشحونة`)}`}
      </p>
      {level !== "ok" && (
        <p className="settings-hint settings-danger-text">
          {level === "out"
            ? t(lang, "Your Emith requests are used up.", "خلصت طلبات Emith تبعتك.")
            : t(lang, "You're running low on Emith requests.", "قرّبت تخلص طلبات Emith تبعتك.")}
        </p>
      )}
      {paid ? (
        <Link
          to="/checkout"
          search={{ pack: pack.slug } as never}
          className="settings-button settings-button-primary settings-top-up"
        >
          {t(lang, "Top up Emith", "اشحن طلبات Emith")}
        </Link>
      ) : (
        <p className="settings-hint">
          {t(lang, "Top-ups are for subscribers. ", "الشحن للمشتركين بس. ")}
          <Link to="/pricing" className="settings-text-link">
            {t(lang, "See the plans", "شوف الخطط")}
          </Link>
        </p>
      )}
    </SettingsRow>
  );
}
