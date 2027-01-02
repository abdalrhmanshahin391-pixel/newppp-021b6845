import type { SubscriptionRow } from "./subscription.functions";

export type SettingsLang = "en" | "ar";
export const SETTINGS_SECTIONS = [
  "account",
  "languages",
  "security",
  "plan",
  "usage",
  "billing",
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];
export const settingsText = (lang: SettingsLang, en: string, ar: string) =>
  lang === "ar" ? ar : en;
/** The tabs on top of the page; Security stands under Profile, and Usage under the plan. */
export const SETTINGS_TABS = [
  { section: "account", en: "Account", ar: "الحساب" },
  { section: "languages", en: "Languages", ar: "اللغات" },
  { section: "plan", en: "Plan", ar: "الخطة" },
  { section: "billing", en: "Billing", ar: "الدفع" },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]["section"];
/** The tab a link to a section opens (the addresses of all six sections keep working). */
export function settingsTab(section: SettingsSection): SettingsTab {
  return section === "security" ? "account" : section === "usage" ? "plan" : section;
}
export function settingsSection(value: unknown): SettingsSection {
  return SETTINGS_SECTIONS.includes(value as SettingsSection)
    ? (value as SettingsSection)
    : "account";
}
export function settingsDate(value: string | null | undefined, lang: SettingsLang): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-JO" : "en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}
export function subscriptionLabel(
  subscription: SubscriptionRow | null | undefined,
  lang: SettingsLang,
) {
  if (subscription?.cancel_at_period_end)
    return settingsText(lang, "Cancelled · active until period end", "ملغى · فعّال لنهاية الفترة");
  const labels: Record<string, [string, string]> = {
    active: ["Active", "فعّال"],
    trialing: ["Trial", "تجريبي"],
    past_due: ["Payment needs attention", "الدفع يحتاج متابعة"],
    paused: ["Paused", "متوقف مؤقتًا"],
    canceled: ["Cancelled", "ملغى"],
  };
  const label = subscription?.status ? labels[subscription.status] : undefined;
  if (subscription && !label) return settingsText(lang, "Status not available", "الحالة غير متاحة");
  return label
    ? settingsText(lang, ...label)
    : settingsText(lang, "No recurring subscription", "لا يوجد اشتراك متجدد");
}
