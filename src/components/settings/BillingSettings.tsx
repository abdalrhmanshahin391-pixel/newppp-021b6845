import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  Ban,
  CreditCard,
  Download,
  FileText,
  LifeBuoy,
  Loader2,
  MapPinHouse,
  Repeat,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  cancelSubscription,
  createCustomerPortalSession,
  getMyInvoiceUrl,
  removeSavedPaymentMethod,
  resumeSubscription,
  startCardUpdate,
  type SavedPaymentMethod,
} from "@/lib/subscription.functions";
import type { BillingChangeResult, BillingInvoice } from "@/lib/subscription-management";
import {
  settingsDate,
  settingsText as t,
  subscriptionLabel,
  type SettingsLang,
} from "@/lib/settings";
import {
  SettingsConfirm,
  SettingsFailure,
  SettingsGroup,
  SettingsLoading,
  SettingsNotice,
  SettingsRow,
} from "./SettingsControls";
import type { SettingsData } from "./settings-data";

function feedback(result: BillingChangeResult, lang: SettingsLang) {
  if (result.ok)
    return result.cardRemoved
      ? result.renewalStopped
        ? t(
            lang,
            "Your card was removed and your subscription is cancelled. You keep access until the end of the billing period.",
            "انحذفت البطاقة وانلغى اشتراكك. بتضل عندك الخدمة لنهاية فترة الاشتراك.",
          )
        : t(lang, "Your saved card was removed.", "انحذفت البطاقة المحفوظة.")
      : t(
          lang,
          "Your subscription is cancelled. You keep access until the end of the billing period, and you won’t be charged again.",
          "انلغى اشتراكك. بتضل عندك الخدمة لنهاية فترة الاشتراك، وما رح ننخصم منك مرة ثانية.",
        );
  if (result.cardRemoved)
    return t(
      lang,
      "The card was removed, but this page couldn’t update yet. Refresh the details before trying again.",
      "انحذفت البطاقة، بس الصفحة ما تحدّثت لسا. حدّث المعلومات قبل ما تجرب مرة ثانية.",
    );
  if (result.renewalStopped)
    return result.code === "card_failed"
      ? t(
          lang,
          "Your subscription is cancelled, but the saved card couldn’t be removed. You can try removing it again.",
          "انلغى اشتراكك، بس ما قدرنا نحذف البطاقة المحفوظة. جرّب تحذفها مرة ثانية.",
        )
      : t(
          lang,
          "Your subscription is cancelled, but this page hasn’t updated yet. Refresh the details.",
          "انلغى اشتراكك، بس الصفحة ما تحدّثت لسا. حدّث المعلومات.",
        );
  if (result.code === "sync_pending")
    return t(
      lang,
      "The account details could not be updated. Please refresh before trying again.",
      "تعذّر تحديث معلومات الحساب. حدّثها قبل المحاولة مجددًا.",
    );
  return t(
    lang,
    "We could not confirm the change. Please try again, or contact support if it keeps happening.",
    "ما قدرنا نأكد التغيير. جرّب مرة ثانية، أو تواصل مع الدعم إذا تكرّر.",
  );
}
function invoiceAmount(invoice: BillingInvoice, lang: SettingsLang) {
  try {
    return new Intl.NumberFormat(lang === "ar" ? "ar-JO" : "en-US", {
      style: "currency",
      currency: invoice.currency || "USD",
    }).format(invoice.totalCents / 100);
  } catch {
    return `${(invoice.totalCents / 100).toFixed(2)} ${invoice.currency}`;
  }
}

function invoiceStatus(status: BillingInvoice["status"], lang: SettingsLang) {
  if (status === "paid") return t(lang, "Paid", "مدفوعة");
  if (status === "refunded") return t(lang, "Refunded", "مستردّة");
  if (status === "past_due") return t(lang, "Payment due", "بانتظار الدفع");
  return t(lang, "Billed", "صادرة");
}

export function BillingSettings({
  lang,
  subscription,
  cards,
  invoices,
}: {
  lang: SettingsLang;
  subscription: SettingsData["subscription"];
  cards: SettingsData["cards"];
  invoices: SettingsData["invoices"];
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const cancelFn = useServerFn(cancelSubscription);
  const removeFn = useServerFn(removeSavedPaymentMethod);
  const portalFn = useServerFn(createCustomerPortalSession);
  const resumeFn = useServerFn(resumeSubscription);
  const cardUpdateFn = useServerFn(startCardUpdate);
  const invoiceUrlFn = useServerFn(getMyInvoiceUrl);
  const [cardBusy, setCardBusy] = useState(false);
  const [invoiceBusy, setInvoiceBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"cancel" | SavedPaymentMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const guard = useRef(false);
  const portalGuard = useRef(false);
  const [message, setMessage] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const sub = subscription.data;
  const end = settingsDate(sub?.current_period_end, lang);
  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["my-subscription", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["my-payment-methods", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["my-plan-usage", user?.id] }),
      queryClient.invalidateQueries({ queryKey: ["my-invoices", user?.id] }),
    ]);
  }
  const locked = busy || portalBusy || cardBusy;
  async function resume() {
    if (guard.current || portalGuard.current) return;
    guard.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await resumeFn();
      setMessage({
        kind: "success",
        text: t(
          lang,
          "Your subscription is back on and will renew on its usual date. It can take a minute to show here.",
          "رجع اشتراكك وبيتجدد بموعده المعتاد. ممكن ياخد دقيقة ليظهر هون.",
        ),
      });
      await refresh();
    } catch {
      setMessage({
        kind: "error",
        text: t(
          lang,
          "We couldn’t turn your subscription back on. Please try again.",
          "ما قدرنا نرجّع اشتراكك. جرّب مرة ثانية.",
        ),
      });
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  async function updateCard() {
    if (guard.current || portalGuard.current || cardBusy) return;
    setCardBusy(true);
    setMessage(null);
    try {
      // Dodo's own secure page takes the new card, then brings the learner back here.
      const result = await cardUpdateFn();
      window.location.assign(result.url);
    } catch {
      setMessage({
        kind: "error",
        text: t(
          lang,
          "The card form couldn’t be opened. Please try again.",
          "تعذّر فتح نموذج البطاقة. جرّب مرة ثانية.",
        ),
      });
      setCardBusy(false);
    }
  }
  async function downloadInvoice(id: string) {
    if (invoiceBusy) return;
    setInvoiceBusy(id);
    setMessage(null);
    // Open the tab now, while the click still counts, so popup blockers allow it.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const { url } = await invoiceUrlFn({ data: { paymentId: id } });
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch {
      tab?.close();
      setMessage({
        kind: "error",
        text: t(
          lang,
          "This invoice couldn’t be opened. Please try again.",
          "تعذّر فتح هذه الفاتورة. جرّب مرة ثانية.",
        ),
      });
    } finally {
      setInvoiceBusy(null);
    }
  }
  async function apply() {
    if (!confirm || guard.current || portalGuard.current) return;
    if (confirm === "cancel" && !sub?.paddle_subscription_id) return;
    guard.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const result =
        confirm === "cancel"
          ? await cancelFn({ data: { subscriptionId: sub!.paddle_subscription_id } })
          : await removeFn({ data: { cardId: confirm.id } });
      setMessage({
        kind: result.ok
          ? "success"
          : result.renewalStopped || result.cardRemoved
            ? "info"
            : "error",
        text: feedback(result, lang),
      });
      setConfirm(null);
      await refresh();
    } catch {
      setConfirm(null);
      setMessage({
        kind: "error",
        text: t(
          lang,
          "We couldn’t complete this request. Refresh the details before trying again.",
          "تعذّر إكمال الطلب. حدّث المعلومات قبل المحاولة مجددًا.",
        ),
      });
      await refresh();
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  async function portal() {
    if (portalGuard.current || guard.current) return;
    portalGuard.current = true;
    setPortalBusy(true);
    setMessage(null);
    try {
      const result = await portalFn();
      window.location.assign(result.url);
    } catch {
      setMessage({
        kind: "error",
        text: t(
          lang,
          "Billing details couldn’t be opened. Please try again.",
          "ما قدرنا نفتح بيانات الفوترة. جرّب مرة ثانية.",
        ),
      });
    } finally {
      portalGuard.current = false;
      setPortalBusy(false);
    }
  }
  const active = !!sub && sub.status !== "canceled" && !!sub.paddle_subscription_id;
  const hasBillingAccount = !!sub?.paddle_customer_id || !!invoices.data?.length;
  const stopping = !!sub?.cancel_at_period_end;
  const over = sub?.status === "canceled" || sub?.status === "paused";
  return (
    <>
      {message && <SettingsNotice kind={message.kind}>{message.text}</SettingsNotice>}
      <SettingsGroup
        title={t(lang, "Subscription", "الاشتراك")}
        action={
          <button
            type="button"
            className="set-group-action"
            disabled={cards.isFetching || subscription.isFetching || invoices.isFetching || busy}
            onClick={() => void refresh()}
          >
            <RotateCw size={15} aria-hidden="true" />
            {t(lang, "Refresh details", "تحديث المعلومات")}
          </button>
        }
      >
        {subscription.isError ? (
          <SettingsFailure lang={lang} onRetry={() => void subscription.refetch()} />
        ) : subscription.isPending ? (
          <SettingsLoading lang={lang} />
        ) : (
          <>
            <SettingsRow
              icon={Repeat}
              label={subscriptionLabel(sub, lang)}
              value={
                end &&
                (over
                  ? t(lang, `Billing period ended: ${end}`, `انتهت فترة الاشتراك: ${end}`)
                  : stopping
                    ? t(
                        lang,
                        `You keep access until ${end}. You won’t be charged again.`,
                        `الخدمة متاحة لك حتى ${end}، وما رح ننخصم منك مرة ثانية.`,
                      )
                    : t(lang, `Renews on ${end}`, `بيتجدد بتاريخ ${end}`))
              }
              link={{ to: "/pricing" }}
              end={
                <span className="set-row-go">
                  {active
                    ? t(lang, "Change plan", "غيّر الخطة")
                    : t(lang, "See plans", "شوف الخطط")}
                </span>
              }
            />
            {active && (
              <SettingsRow
                icon={CreditCard}
                label={t(lang, "Card for your subscription", "بطاقة اشتراكك")}
                value={t(
                  lang,
                  "We charge it when your plan renews. Tap to replace it.",
                  "بنخصم منها لما تتجدد خطتك. اضغط لتغيّرها.",
                )}
                onClick={() => void updateCard()}
                disabled={locked}
                busy={cardBusy}
              />
            )}
            {active && !stopping && (
              <SettingsRow
                icon={Ban}
                danger
                label={t(lang, "Cancel subscription", "إلغاء الاشتراك")}
                value={t(
                  lang,
                  "You keep access until the end of the period.",
                  "بتضل عندك الخدمة لنهاية الفترة.",
                )}
                popup
                onClick={() => setConfirm("cancel")}
                disabled={locked}
              />
            )}
            {active && stopping && (
              <SettingsRow
                icon={RotateCcw}
                label={t(lang, "Resume subscription", "رجّع الاشتراك")}
                value={t(lang, "It renews on its usual date again.", "بيرجع يتجدد بموعده المعتاد.")}
                onClick={() => void resume()}
                disabled={locked}
                busy={busy}
              />
            )}
          </>
        )}
      </SettingsGroup>
      <SettingsGroup
        title={t(lang, "Saved cards", "البطاقات المحفوظة")}
        note={
          cards.data?.length
            ? t(
                lang,
                "Removing a card also cancels any subscription paid with it.",
                "حذف البطاقة بيلغي كمان أي اشتراك مدفوع فيها.",
              )
            : undefined
        }
      >
        {cards.isError ? (
          <SettingsFailure lang={lang} onRetry={() => void cards.refetch()} />
        ) : cards.isPending ? (
          <SettingsLoading lang={lang} />
        ) : cards.data?.length ? (
          cards.data.map((card) => (
            <SettingsRow
              key={card.id}
              icon={CreditCard}
              label={
                <bdi dir="ltr">
                  {card.card_brand.toUpperCase()} ···· {card.card_last4}
                </bdi>
              }
              value={
                card.card_exp_month &&
                card.card_exp_year && (
                  <>
                    {t(lang, "Expires", "تنتهي في")}{" "}
                    <bdi>
                      {String(card.card_exp_month).padStart(2, "0")}/{card.card_exp_year}
                    </bdi>
                  </>
                )
              }
              end={
                <button
                  type="button"
                  className="settings-button settings-button-secondary"
                  onClick={() => setConfirm(card)}
                  disabled={locked || subscription.isPending || subscription.isError}
                >
                  {t(lang, "Remove", "إزالة")}
                </button>
              }
            />
          ))
        ) : (
          <p className="set-empty">
            {t(lang, "No cards saved on your account.", "ما في بطاقات محفوظة على حسابك.")}
          </p>
        )}
      </SettingsGroup>
      <SettingsGroup title={t(lang, "Invoices", "الفواتير")}>
        {invoices.isError ? (
          <SettingsFailure lang={lang} onRetry={() => void invoices.refetch()} />
        ) : invoices.isPending ? (
          <SettingsLoading lang={lang} />
        ) : invoices.data?.length ? (
          invoices.data.map((invoice) => (
            <SettingsRow
              key={invoice.id}
              icon={FileText}
              label={
                <>
                  <bdi className="set-amount">{invoiceAmount(invoice, lang)}</bdi>
                  <span className="set-badge" data-state={invoice.status}>
                    {invoiceStatus(invoice.status, lang)}
                  </span>
                </>
              }
              value={
                <>
                  <span dir="auto">{invoice.description}</span>
                  {" · "}
                  {settingsDate(invoice.date, lang) ??
                    t(lang, "Date not available", "التاريخ غير متاح")}
                  {invoice.invoiceNumber && (
                    <>
                      {" · "}
                      <bdi>{invoice.invoiceNumber}</bdi>
                    </>
                  )}
                </>
              }
              end={
                <button
                  type="button"
                  className="settings-button settings-button-secondary"
                  disabled={!!invoiceBusy}
                  onClick={() => void downloadInvoice(invoice.id)}
                  aria-label={t(
                    lang,
                    `Download invoice ${invoice.invoiceNumber ?? ""}`.trim(),
                    `تنزيل الفاتورة ${invoice.invoiceNumber ?? ""}`.trim(),
                  )}
                >
                  {invoiceBusy === invoice.id ? (
                    <Loader2 size={16} className="settings-spinner" aria-hidden="true" />
                  ) : (
                    <Download size={16} aria-hidden="true" />
                  )}
                  PDF
                </button>
              }
            />
          ))
        ) : (
          <p className="set-empty">{t(lang, "No payments yet.", "ما في دفعات لسا.")}</p>
        )}
      </SettingsGroup>
      <SettingsGroup>
        {hasBillingAccount && (
          <SettingsRow
            icon={MapPinHouse}
            label={t(lang, "Billing address & tax details", "عنوان الفوترة وبيانات الضريبة")}
            value={t(
              lang,
              "The name, address and tax number printed on your invoices.",
              "الاسم والعنوان والرقم الضريبي اللي بيطلعوا على فواتيرك.",
            )}
            onClick={() => void portal()}
            disabled={locked}
            busy={portalBusy}
          />
        )}
        <SettingsRow
          icon={LifeBuoy}
          label={t(lang, "Contact support", "تواصل مع الدعم")}
          value={t(lang, "Questions about a payment?", "عندك سؤال عن دفعة؟")}
          link={{ to: "/contact" }}
        />
      </SettingsGroup>
      <SettingsConfirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={
          confirm === "cancel"
            ? t(lang, "Cancel your subscription?", "إلغاء اشتراكك؟")
            : t(lang, "Remove this saved card?", "حذف هذه البطاقة المحفوظة؟")
        }
        confirmLabel={
          confirm === "cancel"
            ? t(lang, "Yes, cancel subscription", "أيوا، ألغِ الاشتراك")
            : t(lang, "Remove card", "إزالة البطاقة")
        }
        lang={lang}
        busy={busy}
        onConfirm={() => void apply()}
      >
        {confirm && confirm !== "cancel" && (
          <p dir="ltr">
            {confirm.card_brand.toUpperCase()} ···· {confirm.card_last4}
          </p>
        )}
        <p>
          {confirm === "cancel"
            ? t(
                lang,
                "You won’t be charged again. You can turn it back on any time before the period ends.",
                "ما رح ننخصم منك مرة ثانية، وبتقدر ترجّعه أي وقت قبل ما تخلص الفترة.",
              )
            : active
              ? t(
                  lang,
                  "Removing this card also cancels your subscription at the end of the billing period.",
                  "حذف البطاقة بيلغي كمان اشتراكك بنهاية فترة الاشتراك.",
                )
              : t(
                  lang,
                  "This card will no longer be saved on your account.",
                  "هاي البطاقة ما رح تضل محفوظة على حسابك.",
                )}
        </p>
        {end && active && (
          <p>{t(lang, `You keep access until ${end}.`, `الخدمة متاحة لك حتى ${end}.`)}</p>
        )}
      </SettingsConfirm>
    </>
  );
}
