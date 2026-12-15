import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { CreditCard, Download, ExternalLink, Loader2 } from "lucide-react";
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
import { initializePaddle, onPaddleEvent } from "@/lib/paddle";
import {
  settingsDate,
  settingsText as t,
  subscriptionLabel,
  type SettingsLang,
} from "@/lib/settings";
import {
  SettingsConfirm,
  SettingsFailure,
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
  const stopCardListener = useRef<(() => void) | null>(null);
  useEffect(() => () => stopCardListener.current?.(), []);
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
      const result = await cardUpdateFn();
      await initializePaddle(result.environment);
      stopCardListener.current?.();
      const stop = onPaddleEvent(({ name }) => {
        if (name === "checkout.completed") {
          setMessage({
            kind: "success",
            text: t(
              lang,
              "Your card was replaced. Future renewals will use the new card.",
              "تغيّرت بطاقتك. التجديدات الجاية رح تنخصم من البطاقة الجديدة.",
            ),
          });
          void refresh();
        }
        if (name === "checkout.completed" || name === "checkout.closed") {
          stop();
          stopCardListener.current = null;
        }
      });
      stopCardListener.current = stop;
      window.Paddle.Checkout.open({
        transactionId: result.transactionId,
        settings: {
          displayMode: "overlay",
          theme: "light",
          locale: lang === "ar" ? "ar" : "en",
          allowLogout: false,
          allowedPaymentMethods: ["card"],
        },
      });
    } catch (error) {
      setMessage({
        kind: "error",
        text:
          error instanceof Error && /payment form|Card payments/.test(error.message)
            ? error.message
            : t(
                lang,
                "The card form couldn’t be opened. Please try again.",
                "تعذّر فتح نموذج البطاقة. جرّب مرة ثانية.",
              ),
      });
    } finally {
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
      const { url } = await invoiceUrlFn({ data: { transactionId: id } });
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
          ? await cancelFn({ data: { paddleSubscriptionId: sub!.paddle_subscription_id } })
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
  return (
    <>
      {message && <SettingsNotice kind={message.kind}>{message.text}</SettingsNotice>}
      {subscription.isError ? (
        <SettingsFailure lang={lang} onRetry={() => void subscription.refetch()} />
      ) : subscription.isPending ? (
        <SettingsLoading lang={lang} />
      ) : (
        <section
          className="settings-billing-summary"
          aria-label={t(lang, "Your subscription", "اشتراكك")}
        >
          <div className="settings-billing-summary-top">
            <div>
              <span className="settings-hint">{t(lang, "Subscription", "الاشتراك")}</span>
              <p className="settings-billing-summary-state">{subscriptionLabel(sub, lang)}</p>
              {end && (
                <p className="settings-hint">
                  {sub?.status === "canceled" || sub?.status === "paused"
                    ? t(lang, `Billing period ended: ${end}`, `انتهت فترة الاشتراك: ${end}`)
                    : sub?.cancel_at_period_end
                      ? t(
                          lang,
                          `You keep access until ${end}. You won’t be charged again.`,
                          `الخدمة متاحة لك حتى ${end}، وما رح ننخصم منك مرة ثانية.`,
                        )
                      : t(lang, `Renews on ${end}`, `بيتجدد بتاريخ ${end}`)}
                </p>
              )}
            </div>
          </div>
          <div className="settings-plan-actions">
            <Link to="/pricing" className="settings-button settings-button-secondary">
              {active ? t(lang, "Change plan", "غيّر الخطة") : t(lang, "See plans", "شوف الخطط")}
            </Link>
            {active && !sub?.cancel_at_period_end && (
              <button
                type="button"
                className="settings-button settings-button-quiet settings-danger-text"
                disabled={locked}
                onClick={() => setConfirm("cancel")}
              >
                {t(lang, "Cancel subscription", "إلغاء الاشتراك")}
              </button>
            )}
            {active && sub?.cancel_at_period_end && (
              <button
                type="button"
                className="settings-button settings-button-primary"
                disabled={locked}
                onClick={() => void resume()}
              >
                {t(lang, "Resume subscription", "رجّع الاشتراك")}
              </button>
            )}
          </div>
        </section>
      )}
      {active && (
        <SettingsRow
          label={t(lang, "Card for your subscription", "بطاقة اشتراكك")}
          hint={t(
            lang,
            "The card we charge when your plan renews. Visa, Mastercard and other debit or credit cards are accepted.",
            "البطاقة اللي بنخصم منها لما تتجدد خطتك. بنقبل فيزا وماستركارد وبطاقات الخصم والائتمان.",
          )}
        >
          <button
            type="button"
            className="settings-button settings-button-secondary"
            disabled={locked}
            onClick={() => void updateCard()}
          >
            {cardBusy ? (
              <Loader2 size={16} className="settings-spinner" aria-hidden="true" />
            ) : (
              <CreditCard size={16} aria-hidden="true" />
            )}
            {cardBusy
              ? t(lang, "Opening…", "جاري الفتح…")
              : t(lang, "Replace card", "تغيير البطاقة")}
          </button>
        </SettingsRow>
      )}
      <SettingsRow
        label={t(lang, "Saved cards", "البطاقات المحفوظة")}
        hint={t(
          lang,
          "Cards saved on your account. Removing a card also cancels any subscription paid with it.",
          "البطاقات المحفوظة على حسابك. حذف البطاقة بيلغي كمان أي اشتراك مدفوع فيها.",
        )}
      >
        {cards.isError ? (
          <SettingsFailure lang={lang} onRetry={() => void cards.refetch()} />
        ) : cards.isPending ? (
          <SettingsLoading lang={lang} />
        ) : cards.data?.length ? (
          <ul className="settings-card-list">
            {cards.data.map((card) => (
              <li key={card.id}>
                <div className="settings-card-details">
                  <CreditCard size={21} aria-hidden="true" />
                  <div>
                    <p dir="ltr">
                      {card.card_brand.toUpperCase()} ···· {card.card_last4}
                    </p>
                    {card.card_exp_month && card.card_exp_year && (
                      <p className="settings-hint">
                        {t(lang, "Expires", "تنتهي في")}{" "}
                        <bdi>
                          {String(card.card_exp_month).padStart(2, "0")}/{card.card_exp_year}
                        </bdi>
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="settings-button settings-button-quiet"
                  onClick={() => setConfirm(card)}
                  disabled={locked || subscription.isPending || subscription.isError}
                >
                  {t(lang, "Remove", "إزالة")}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="settings-hint">
            {t(lang, "No cards saved on your account.", "ما في بطاقات محفوظة على حسابك.")}
          </p>
        )}
      </SettingsRow>
      <SettingsRow
        label={t(lang, "Invoices", "الفواتير")}
        hint={t(
          lang,
          "Every payment, with a PDF invoice you can download.",
          "كل دفعة، مع فاتورة PDF بتقدر تنزّلها.",
        )}
      >
        {invoices.isError ? (
          <SettingsFailure lang={lang} onRetry={() => void invoices.refetch()} />
        ) : invoices.isPending ? (
          <SettingsLoading lang={lang} />
        ) : invoices.data?.length ? (
          <ul className="settings-invoice-list">
            {invoices.data.map((invoice) => (
              <li key={invoice.id}>
                <div className="settings-invoice-main">
                  <p dir="auto">{invoice.description}</p>
                  <p className="settings-hint">
                    {settingsDate(invoice.date, lang) ??
                      t(lang, "Date not available", "التاريخ غير متاح")}
                    {invoice.invoiceNumber && (
                      <>
                        {" · "}
                        <bdi>{invoice.invoiceNumber}</bdi>
                      </>
                    )}
                  </p>
                </div>
                <div className="settings-invoice-side">
                  <bdi className="settings-invoice-amount">{invoiceAmount(invoice, lang)}</bdi>
                  <span className="settings-tag" data-state={invoice.status}>
                    {invoiceStatus(invoice.status, lang)}
                  </span>
                  <button
                    type="button"
                    className="settings-button settings-button-quiet"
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
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="settings-hint">{t(lang, "No payments yet.", "ما في دفعات لسا.")}</p>
        )}
      </SettingsRow>
      {hasBillingAccount && (
        <SettingsRow
          label={t(lang, "Billing address & tax details", "عنوان الفوترة وبيانات الضريبة")}
          hint={t(
            lang,
            "The name, address and tax number printed on your invoices.",
            "الاسم والعنوان والرقم الضريبي اللي بيطلعوا على فواتيرك.",
          )}
        >
          <button
            type="button"
            className="settings-button settings-button-secondary"
            disabled={locked}
            onClick={() => void portal()}
          >
            {portalBusy ? (
              <Loader2 size={16} className="settings-spinner" aria-hidden="true" />
            ) : (
              <ExternalLink size={16} aria-hidden="true" />
            )}
            {portalBusy
              ? t(lang, "Opening…", "جاري الفتح…")
              : t(lang, "Edit billing details", "تعديل بيانات الفوترة")}
          </button>
        </SettingsRow>
      )}
      <div className="settings-actions">
        <span className="settings-hint">
          {t(lang, "Questions about a payment?", "عندك سؤال عن دفعة؟")}{" "}
          <Link to="/contact" className="settings-text-link">
            {t(lang, "Contact support", "تواصل مع الدعم")}
          </Link>
        </span>
        <button
          type="button"
          className="settings-text-link"
          disabled={cards.isFetching || subscription.isFetching || invoices.isFetching || busy}
          onClick={() => void refresh()}
        >
          {t(lang, "Refresh details", "تحديث المعلومات")}
        </button>
      </div>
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
