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
export const SETTINGS_INFO: Record<
  SettingsSection,
  { en: string; ar: string; description: [string, string]; keywords: string }
> = {
  account: {
    en: "Profile",
    ar: "الملف الشخصي",
    description: [
      "Your photo and the details that make this account yours.",
      "صورتك ومعلوماتك الشخصية في مكان واحد.",
    ],
    keywords:
      "name username photo email phone bio profile اسم مستخدم صورة بريد هاتف نبذة معلومات شخصية",
  },
  languages: {
    en: "Languages",
    ar: "اللغات",
    description: [
      "The language you speak and the one you are learning.",
      "لغتك واللغة اللي بتتعلمها.",
    ],
    keywords:
      "language languages learner explain translation english arabic german site لغة لغات لغتي لغتك شرح ترجمة انجليزي إنجليزي عربي ألماني الماني الموقع",
  },
  security: {
    en: "Security",
    ar: "الأمان",
    description: [
      "Manage the password you use to sign in.",
      "إدارة كلمة المرور المستخدمة لتسجيل الدخول.",
    ],
    keywords: "password login security reset كلمة السر كلمة المرور دخول أمان استعادة",
  },
  plan: {
    en: "My plan",
    ar: "خطتي",
    description: [
      "Your membership, benefits and active offers.",
      "اشتراكك ومزاياه والعروض الفعّالة على حسابك.",
    ],
    keywords: "plan subscription upgrade offer pack renewal خطتي خطة اشتراك ترقية باقة عرض تجديد",
  },
  usage: {
    en: "Usage",
    ar: "الاستخدام",
    description: [
      "See what you have used and what is still available.",
      "تعرّف على استهلاكك والرصيد المتبقي لكل خدمة.",
    ],
    keywords:
      "usage allowance balance remaining limits call time emith requests استخدام رصيد حدود استهلاك متبقي وقت المكالمات طلبات",
  },
  billing: {
    en: "Billing & invoices",
    ar: "الدفع والفواتير",
    description: [
      "Manage payment methods, receipts and automatic renewal.",
      "إدارة وسائل الدفع والفواتير والتجديد التلقائي.",
    ],
    keywords:
      "billing invoice payment card cancel receipt dodo دفع فاتورة فواتير بطاقة إلغاء ايقاف إيصال",
  },
};
export function settingsSection(value: unknown): SettingsSection {
  return SETTINGS_SECTIONS.includes(value as SettingsSection)
    ? (value as SettingsSection)
    : "account";
}
export function matchingSettings(query: string): SettingsSection[] {
  const needle = query.trim().toLocaleLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  return SETTINGS_SECTIONS.filter((section) => {
    const info = SETTINGS_INFO[section];
    return `${info.en} ${info.ar} ${info.keywords}`
      .toLocaleLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .includes(needle);
  });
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
