import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock3, Phone, Plus, Sparkles } from "lucide-react";
import { useVoiceTime } from "@/hooks/useVoiceTime";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useCallTimeTopUp, useEmithTopUp, useStartingPrice } from "@/hooks/useUsageOffers";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { usePlan } from "@/hooks/usePlan";
import { useEmithAdminTest } from "@/hooks/useEmithAdminTest";
import { AdminEmithReport, AdminEmithSwitch } from "@/components/AdminEmithTest";
import { useDismiss } from "@/components/header/useDismiss";
import { MenuPanel, useInMenuGroup, useMenuTrigger } from "@/components/header/MenuGroup";
import { boughtLeft, givenOnce, groqRequestLevel, totalLeft } from "@/lib/groq-requests";
import { isPaidPlan } from "@/lib/emith-packs";
import {
  allowanceWords,
  chipView,
  meter,
  perWords,
  timeWords,
  type MeterLevel,
} from "@/lib/usage-card";
import "./usage-card.css";

const EMITH_FACE = "/media/home/emith/emith-avatar.webp";
const EMITH_WAVE = "/media/home/emith/emith-wave.webp";

/**
 * The usage chip in the top bar and its card (Dec 2026, after the owner found the old one ugly and
 * unclear): the books page's black with Emith, the plan's name, and two meters, call time and Emith
 * requests, each with one line on extras and when it comes back. The chip always says something:
 * the call time left, the Emith requests left on a plan without calls, or "Plan". Top-up buttons
 * show only to learners who may buy them (the server decides, see useUsageOffers); a free plan sees
 * its free minutes and requests (given once) and the way to the plans instead. `inline` shows the card in the flow (the phone menu).
 * An admin also has a button beside the chip: no limit, or a test of 500 Emith requests (Dec 24
 * 2026); the chip then counts those and the card says what the last request took and cost.
 */
export function CreditsMeter({
  open: controlled,
  onOpenChange,
  inline,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  inline?: boolean;
}) {
  const lang = useUiLanguage() === "ar" ? "ar" : "en";
  const ar = lang === "ar";
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const plan = usePlan();
  const voice = useVoiceTime();
  const requests = useGroqRequests();
  const emithTopUp = useEmithTopUp();
  const timeTopUp = useCallTimeTopUp();
  const adminTest = useEmithAdminTest(ar);
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = useCallback(
    (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwn(next)),
    [onOpenChange],
  );
  const box = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const inGroup = useInMenuGroup();
  useDismiss(open && !inline && !inGroup, () => setOpen(false), box);
  const trigger = useMenuTrigger({ id: "credits", open, onOpenChange: setOpen });

  const row = (plan.data?.plan ?? null) as Record<string, any> | null;
  const admin = plan.isAdmin;
  const subscriber = admin || isPaidPlan(row);
  const from = useStartingPrice(!subscriber && open);
  const number = (n: number) => n.toLocaleString(ar ? "ar-JO" : "en-US");
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(ar ? "ar" : "en", { day: "numeric", month: "short" });

  // Call time: what is left in all (voice.seconds), the plan's own share of it on the bar, and the
  // bought hours apart ("+ 2 h extra").
  const vd = voice.data as
    | (NonNullable<typeof voice.data> & {
        boughtSeconds?: number | null;
        boughtUsable?: boolean | null;
      })
    | undefined;
  const limit = Number(vd?.limitSeconds ?? 0) || 0;
  const unlimitedCalls = !!vd?.unlimited;
  const hasCalls = !!vd && (unlimitedCalls || limit > 0);
  const bought = vd?.boughtUsable ? Math.max(0, Number(vd.boughtSeconds ?? 0) || 0) : 0;
  const callLeft = voice.seconds ?? 0;
  const ownLeft = Math.max(0, callLeft - bought);
  const call = meter(callLeft, limit);
  const daily = row?.free_talk_period === "daily" || vd?.period?.length === 10;
  const callsOnce = vd?.period === "lifetime";

  // Emith requests: this month's own on the bar, bought ones apart.
  const status = requests.data;
  const capped = !!status && !status.unlimited && status.limit !== null && status.left !== null;
  const emithLevel = groqRequestLevel(status);
  const emithBought = boughtLeft(status);
  // The free start: minutes and requests given once. What the free card says about them.
  const emithOnce = givenOnce(status) && capped && status.limit! > 0;
  const freeCalls = callsOnce && !unlimitedCalls && limit > 0;
  const freeStart = freeCalls || emithOnce;
  const freeOver =
    freeStart && (!freeCalls || call.level === "out") && (!emithOnce || emithLevel === "out");

  const chip = chipView(
    {
      loading: voice.isLoading || requests.isLoading,
      admin,
      callSeconds: hasCalls ? voice.seconds : undefined,
      hasCalls,
      emithLeft:
        requests.isError || !status ? undefined : status.unlimited ? null : totalLeft(status),
      emithLevel,
      callLevel: call.level,
    },
    lang,
  );

  const offer = plan.data as { offer_name?: string | null; offer_expires_at?: string | null };
  const offerName = offer?.offer_name;
  const offerEnds = offer?.offer_expires_at;
  const daysLeft = offerEnds
    ? Math.max(0, Math.ceil((new Date(offerEnds).getTime() - Date.now()) / 86_400_000))
    : null;

  const close = () => setOpen(false);
  const flag = (level: MeterLevel) =>
    level === "out"
      ? tr("Used up", "خلص")
      : level === "low"
        ? tr("Running low", "قرّب يخلص")
        : null;
  const talkSeconds = Number(row?.free_talk_seconds ?? 0) || 0;
  const onceNote = tr("Free, once per account", "مجانًا، مرة لكل حساب");
  const includes = [
    talkSeconds > 0
      ? tr(
          `${timeWords(talkSeconds, "en")} of calls${perWords(row?.free_talk_period, "en")}`,
          `مكالمات ${allowanceWords(talkSeconds, row?.free_talk_period, "ar")}`,
        )
      : null,
    capped && !status.test && status.limit! > 0
      ? tr(
          `${number(status.limit!)} Emith requests a month`,
          `${number(status.limit!)} طلب Emith بالشهر`,
        )
      : null,
  ].filter(Boolean) as string[];

  const callMeter = hasCalls ? (
    <Meter
      icon={<Phone size={15} aria-hidden="true" />}
      label={tr("Calls with Uzywa", "مكالمات مع Uzywa")}
      level={unlimitedCalls ? "ok" : call.level}
      flag={unlimitedCalls ? null : flag(call.level)}
      share={unlimitedCalls ? 1 : meter(ownLeft, limit).share}
      big={unlimitedCalls ? tr("Unlimited", "بلا حد") : timeWords(ownLeft, lang)}
      of={
        unlimitedCalls
          ? null
          : tr(`left of ${timeWords(limit, "en")}`, `باقي من ${timeWords(limit, "ar")}`)
      }
      notes={[
        bought > 0
          ? tr(`+ ${timeWords(bought, "en")} extra`, `+ ${timeWords(bought, "ar")} إضافي`)
          : null,
        vd?.resetsAt && !unlimitedCalls
          ? daily
            ? tr("Refills at midnight", "بيرجع كامل نص الليل")
            : call.level === "out"
              ? tr(`Back on ${date(vd.resetsAt)}`, `برجع ${date(vd.resetsAt)}`)
              : tr(`Renews ${date(vd.resetsAt)}`, `بيتجدد ${date(vd.resetsAt)}`)
          : freeCalls
            ? onceNote
            : null,
      ]}
    />
  ) : null;

  const emithMeter =
    status && (status.unlimited || (capped && status.limit! > 0)) ? (
      <Meter
        icon={<Sparkles size={15} aria-hidden="true" />}
        label={tr("Emith requests", "طلبات Emith")}
        level={status.unlimited ? "ok" : emithLevel}
        flag={status.unlimited ? null : flag(emithLevel)}
        share={status.unlimited ? 1 : meter(status.left!, status.limit!).share}
        big={status.unlimited ? tr("Unlimited", "بلا حد") : number(status.left!)}
        of={
          status.unlimited
            ? null
            : tr(`left of ${number(status.limit!)}`, `باقي من ${number(status.limit!)}`)
        }
        notes={[
          emithBought > 0
            ? tr(`+ ${number(emithBought)} from top-ups`, `+ ${number(emithBought)} مشحونة`)
            : null,
          capped && status.resetsAt
            ? emithLevel === "out"
              ? tr(`Back on ${date(status.resetsAt)}`, `بترجع ${date(status.resetsAt)}`)
              : tr(`Renews ${date(status.resetsAt)}`, `بتتجدد ${date(status.resetsAt)}`)
            : emithOnce
              ? onceNote
              : null,
        ]}
      >
        {admin && status.test && (
          <AdminEmithReport
            report={status.test}
            usedMilli={Number(status.usedMilli ?? 0) || 0}
            lang={lang}
          />
        )}
      </Meter>
    ) : null;

  const canAdd = Boolean(emithTopUp.href || timeTopUp.href);
  const actions = canAdd && (
    <div className="uz-usage-more">
      <p className="uz-usage-more-title">{tr("Add more", "زيد")}</p>
      <div className="uz-usage-actions">
        {emithTopUp.href && emithTopUp.pack && (
          <Link
            to="/checkout"
            search={{ pack: emithTopUp.pack.slug } as never}
            onClick={close}
            className="uz-usage-add"
          >
            <Plus size={15} aria-hidden="true" />
            {tr("Emith requests", "طلبات Emith")}
          </Link>
        )}
        {timeTopUp.href && timeTopUp.pack && (
          <Link
            to="/checkout"
            search={{ time: timeTopUp.pack.slug } as never}
            onClick={close}
            className="uz-usage-add"
          >
            <Plus size={15} aria-hidden="true" />
            {tr("Call time", "وقت مكالمات")}
          </Link>
        )}
      </div>
    </div>
  );

  const body = subscriber ? (
    <div className="uz-usage" data-tone="plan" dir={ar ? "rtl" : "ltr"}>
      <div className="uz-usage-head">
        <EmithFace size={44} className="uz-usage-face" />
        <div className="min-w-0">
          <p className="uz-usage-kicker">{admin ? tr("Admin", "أدمن") : tr("Your plan", "خطتك")}</p>
          <p className="uz-usage-plan">
            {!admin
              ? plan.planName
              : status?.test
                ? tr("Testing with 500", "تجربة بـ500 طلب")
                : tr("Everything open", "كل إشي مفتوح")}
          </p>
        </div>
      </div>
      {includes.length > 0 && <p className="uz-usage-includes">{includes.join(" · ")}</p>}
      {offerName && (
        <p className="uz-usage-offer">
          {offerName}
          {daysLeft !== null &&
            tr(
              ` · ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`,
              ` · باقي ${number(daysLeft)} ${daysLeft === 1 ? "يوم" : "أيام"}`,
            )}
        </p>
      )}
      {callMeter}
      {emithMeter}
      {actions}
      <Link
        to="/settings"
        search={{ section: "plan" } as never}
        onClick={close}
        className="uz-usage-link"
      >
        {tr("Plan details", "تفاصيل الخطة")}
        <ArrowRight size={15} aria-hidden="true" className="uz-usage-arrow" />
      </Link>
    </div>
  ) : (
    <div className="uz-usage" data-tone="free" dir={ar ? "rtl" : "ltr"}>
      <div className="uz-usage-stage" aria-hidden="true">
        <span className="uz-usage-glow" />
        <span className="uz-usage-marks" />
        <img className="uz-usage-wave" src={EMITH_WAVE} alt="" width={112} height={137} />
      </div>
      <p className="uz-usage-kicker">{tr("Free plan", "الخطة المجانية")}</p>
      <p className="uz-usage-title">
        {!freeStart
          ? tr("Talk with Uzywa and get more from Emith", "احكِ مع Uzywa وخذ أكثر من Emith")
          : freeOver
            ? tr("Your free start is used up", "خلصت بدايتك المجانية")
            : tr("Lessons, books and games are open", "الدروس والكتب والألعاب مفتوحة إلك")}
      </p>
      <p className="uz-usage-sub">
        {freeStart
          ? tr(
              `${freeOver ? "Books and lessons stay open. " : ""}With a plan, calls and Emith requests renew.${from ? ` Plans start at ${from} a month.` : ""}`,
              `${freeOver ? "الكتب والدروس بتضل مفتوحة. " : ""}مع الخطة بيصير عندك وقت مكالمات وطلبات Emith بتتجدد.${from ? ` الخطط بتبدأ من ${from} بالشهر.` : ""}`,
            )
          : from
          ? tr(
              `Calls and more Emith requests come with a plan. Plans start at ${from} a month.`,
              `المكالمات وطلبات Emith أكثر بتيجي مع الخطة. الخطط بتبدأ من ${from} بالشهر.`,
            )
          : tr(
              "Calls and more Emith requests come with a plan.",
              "المكالمات وطلبات Emith أكثر بتيجي مع الخطة.",
            )}
      </p>
      {callMeter}
      {emithMeter}
      <Link to="/pricing" onClick={close} className="uz-usage-go">
        {tr("See the plans", "شوف الخطط")}
        <ArrowRight size={16} aria-hidden="true" className="uz-usage-arrow" />
      </Link>
    </div>
  );

  const label = tr("Your plan and what's left", "خطتك وشو باقي");
  const chipIcon =
    chip.icon === "clock" ? (
      <Clock3 size={17} aria-hidden="true" />
    ) : (
      <EmithFace size={22} className="uz-usage-chip-face" />
    );

  if (inline) {
    return (
      <div ref={box}>
        <div className="uz-usage-line">
          <button
            type="button"
            data-rh-trigger
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={panelId}
            className="rh-item uz-usage-row"
          >
            {chipIcon}
            {admin ? tr("Admin", "أدمن") : plan.planName}
            <span dir="auto" className="rh-item-dim">
              · {chip.text}
            </span>
          </button>
          <AdminEmithSwitch test={adminTest} lang={lang} />
        </div>
        {open && (
          <div id={panelId} className="uz-usage-inline" aria-label={label}>
            {body}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="uz-usage-line relative" ref={box}>
      <button
        ref={trigger.ref}
        type="button"
        data-rh-trigger
        onClick={trigger.onClick}
        onPointerEnter={trigger.onPointerEnter}
        onKeyDown={trigger.onKeyDown}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-open={open ? "true" : "false"}
        aria-label={`${label}: ${chip.text}`}
        className="rh-credits-chip"
      >
        {chipIcon}
        <span dir="auto" className="rh-chip-time" data-level={chip.level}>
          {chip.text}
        </span>
      </button>
      <AdminEmithSwitch test={adminTest} lang={lang} />
      <MenuPanel
        id="credits"
        open={open}
        panelId={panelId}
        width={320}
        label={label}
        fallbackClassName="rh-card uz-usage-card"
      >
        {body}
      </MenuPanel>
    </div>
  );
}

/** Emith's head on her pale disc, the same as the account button's picture. */
function EmithFace({ size, className }: { size: number; className: string }) {
  return (
    <span className={`rh-avatar rh-emith ${className}`} style={{ width: size, height: size }}>
      <img
        src={EMITH_FACE}
        alt=""
        className="rh-emith-img"
        width={size}
        height={size}
        decoding="async"
        draggable={false}
      />
    </span>
  );
}

/** One meter: what it counts, the big number, how full, one line on extras and refills, and more. */
function Meter({
  icon,
  label,
  level,
  flag,
  share,
  big,
  of,
  notes,
  children,
}: {
  icon: ReactNode;
  label: string;
  level: MeterLevel;
  flag: string | null;
  share: number;
  big: string;
  of: string | null;
  notes: (string | null)[];
  children?: ReactNode;
}) {
  const shown = notes.filter(Boolean) as string[];
  const percent = Math.round(Math.max(0, Math.min(1, share)) * 100);
  return (
    <section className="uz-usage-meter" data-level={level} aria-label={label}>
      <p className="uz-usage-label">
        {icon}
        {label}
        {flag && <span className="uz-usage-flag">{flag}</span>}
      </p>
      <p className="uz-usage-figure">
        <b dir="auto">{big}</b>
        {of && <span dir="auto">{of}</span>}
      </p>
      <span
        className="uz-usage-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </span>
      {shown.length > 0 && (
        <p dir="auto" className="uz-usage-note">
          {shown.join(" · ")}
        </p>
      )}
      {children}
    </section>
  );
}
