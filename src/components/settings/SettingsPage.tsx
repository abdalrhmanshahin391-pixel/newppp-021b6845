import { useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CircleUserRound, CreditCard, Crown, Languages } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useLang } from "@/components/LanguageProvider";
import { useAuth } from "@/hooks/useAuth";
import {
  SETTINGS_TABS,
  settingsTab,
  settingsText as t,
  type SettingsSection,
} from "@/lib/settings";
import { useSettingsData } from "./settings-data";
import { ProfileSettings } from "./ProfileSettings";
import { SecuritySettings } from "./SecuritySettings";
import { LanguageSettings } from "./LanguageSettings";
import { PlanSettings, UsageSettings } from "./PlanSettings";
import { BillingSettings } from "./BillingSettings";
import { SettingsLoading } from "./SettingsControls";
import "./settings.css";

const ICONS = {
  account: CircleUserRound,
  languages: Languages,
  plan: Crown,
  billing: CreditCard,
};

/**
 * Settings: four tabs on top, and under them white groups of rows. Every row says what it is set to
 * now and opens its own small window (or page) to change it, so the page itself is only read.
 */
export function SettingsPage({ section }: { section: SettingsSection }) {
  const { lang } = useLang();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const tab = settingsTab(section);
  const data = useSettingsData(user?.id, tab);
  const settled = tab !== "plan" || (!data.plan.isPending && !data.subscription.isPending);

  useEffect(() => {
    if (!loading && !user)
      void navigate({
        to: "/login",
        search: { next: `/settings?section=${section}` },
        replace: true,
      });
  }, [loading, user, section, navigate]);

  // A link to Security or Usage lands on that group, once what stands above it has its height.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn || !settled || section === tab) return;
    // After the router, which puts a page just opened at its top.
    const timer = window.setTimeout(
      () => document.getElementById(`settings-${section}`)?.scrollIntoView({ block: "start" }),
      60,
    );
    return () => window.clearTimeout(timer);
  }, [signedIn, settled, section, tab]);

  return (
    <div className="settings-page">
      <SiteHeader />
      <main className="set-page set-page-wrap" dir={lang === "ar" ? "rtl" : "ltr"}>
        <div className="set-top">
          <h1>{t(lang, "Settings", "الإعدادات")}</h1>
          <Link to="/" className="set-back">
            <ArrowLeft size={16} aria-hidden="true" />
            {t(lang, "Back to site", "العودة للموقع")}
          </Link>
        </div>
        {loading || !user ? (
          <SettingsLoading lang={lang} />
        ) : (
          <>
            <nav className="set-tabs" aria-label={t(lang, "Settings", "الإعدادات")}>
              <div>
                {SETTINGS_TABS.map((item) => {
                  const Icon = ICONS[item.section];
                  return (
                    <Link
                      key={item.section}
                      to="/settings"
                      search={{ section: item.section }}
                      aria-current={tab === item.section ? "page" : undefined}
                    >
                      <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
                      {item[lang]}
                    </Link>
                  );
                })}
              </div>
            </nav>
            <div className="set-groups" key={tab}>
              {tab === "account" && (
                <>
                  <ProfileSettings key={user.id} lang={lang} />
                  <SecuritySettings lang={lang} />
                </>
              )}
              {tab === "languages" && <LanguageSettings lang={lang} />}
              {tab === "plan" && (
                <>
                  <PlanSettings lang={lang} query={data.plan} subscription={data.subscription} />
                  <UsageSettings lang={lang} />
                </>
              )}
              {tab === "billing" && (
                <BillingSettings
                  lang={lang}
                  subscription={data.subscription}
                  cards={data.cards}
                  invoices={data.invoices}
                />
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
