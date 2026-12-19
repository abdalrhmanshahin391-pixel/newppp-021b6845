import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ChevronDown,
  Eye,
  LayoutGrid,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { openWelcome } from "@/lib/auth-dialog";
import { setViewAsLearner, useAuth } from "@/hooks/useAuth";

import { getSupabase } from "@/integrations/supabase/lazy";
import { CreditsMeter } from "@/components/CreditsMeter";
import { HeaderResourcesMenu } from "@/components/header/HeaderResourcesMenu";
import { MenuGroup, MenuPanel, useMenuTrigger } from "@/components/header/MenuGroup";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { BRAND_NAME } from "@/lib/brand";
import { StartLearningLink } from "@/components/StartLearningLink";
import { LanguageMenu } from "@/components/language/LanguageMenu";
import { NewsInbox } from "@/components/header/NewsInbox";
import { TourStrip } from "@/components/tour/TourStrip";
import { openUzywaTour } from "@/lib/uzywa-tour";
import { StreakBadge, StreakHost } from "@/components/streak/StreakBadge";

const MAIN_LINKS = [
  { to: "/games", en: "Games", ar: "الألعاب" },
  { to: "/books", en: "Library", ar: "المكتبة" },
  { to: "/pricing", en: "Pricing", ar: "الأسعار" },
] as const;

// Keep one disclosure open, including the dedicated language trigger on smaller screens.
type OpenMenu =
  | "resources"
  | "credits"
  | "account"
  | "language"
  | "language-phone"
  | "inbox"
  | "inbox-phone"
  | null;

function isHere(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

/**
 * Everyone's picture in the bar is Emith (Dec 2026): learners no longer set a photo of their own.
 * A square crop of her head, so the whole head (bun included) sits inside the circle.
 */
const EMITH_AVATAR = "/media/home/emith/emith-avatar.webp";

function EmithAvatar({ size }: { size: number }) {
  return (
    <span className="rh-avatar rh-emith" style={{ width: size, height: size }}>
      <img
        src={EMITH_AVATAR}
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

/** The avatar button and its menu: who you are, settings, plans, install, admin, log out. */
function AccountMenu({
  open,
  onOpenChange,
  arabic,
  name,
  role,
  isAdmin,
  isRealAdmin,
  onLogout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  arabic: boolean;
  name: string;
  role: string;
  isAdmin: boolean;
  isRealAdmin: boolean;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const accountId = useId();
  const trigger = useMenuTrigger({ id: "account", open, onOpenChange });
  return (
    <div className="rh-account-anchor">
      <button
        ref={trigger.ref}
        type="button"
        data-rh-trigger
        onClick={trigger.onClick}
        onPointerEnter={trigger.onPointerEnter}
        onKeyDown={trigger.onKeyDown}
        aria-label={arabic ? "قائمة الحساب" : "Account menu"}
        aria-expanded={open}
        aria-controls={open ? accountId : undefined}
        data-open={open ? "true" : "false"}
        className="rh-avatar-btn"
      >
        <EmithAvatar size={36} />
        <ChevronDown size={15} className="rh-chevron" aria-hidden="true" />
      </button>
      <MenuPanel
        id="account"
        open={open}
        panelId={accountId}
        width={288}
        label="Account"
        fallbackClassName="rh-card rh-account"
      >
        <div className="uz-mp-body rh-account-body">
          <div className="rh-who">
            <EmithAvatar size={44} />
            <div className="min-w-0">
              <p className="rh-who-name">{greeting(arabic, name)}</p>
              <span className="rh-badge">{role}</span>
            </div>
          </div>
          <div className="rh-rule" />
          <Link to="/settings" search={{ section: "account" }} data-mp-item className="rh-item">
            <Settings size={18} aria-hidden="true" />
            {t("nav.settings")}
          </Link>
          <Link to="/pricing" data-mp-item className="rh-item">
            <ReceiptText size={18} aria-hidden="true" />
            {arabic ? "الباقات والأسعار" : "Plans & pricing"}
          </Link>
          {isRealAdmin && (
            <>
              <div className="rh-rule" />
              <LearnerViewItem arabic={arabic} learnerView={!isAdmin} menuItem />
              {isAdmin && (
                <Link to="/admin" data-mp-item className="rh-item">
                  <LayoutGrid size={18} aria-hidden="true" />
                  {arabic ? "الإدارة" : "Admin"}
                </Link>
              )}
            </>
          )}
          <div className="rh-rule" />
          <button type="button" data-mp-item onClick={onLogout} className="rh-item rh-item-danger">
            <LogOut size={18} aria-hidden="true" />
            {t("cms.header.logout")}
          </button>
        </div>
      </MenuPanel>
    </div>
  );
}

/** The top of the account menu: «مرحبا، …» / "Hello, …" with the learner's name. */
function greeting(arabic: boolean, name: string): string {
  const who = name.trim();
  if (arabic) return who ? `مرحبا، ${who}` : "مرحبا";
  return who ? `Hello, ${who}` : "Hello";
}

/** An admin's switch between the site as a learner sees it and their own admin view. */
function LearnerViewItem({
  arabic,
  learnerView,
  menuItem = false,
}: {
  arabic: boolean;
  learnerView: boolean;
  menuItem?: boolean;
}) {
  const Icon = learnerView ? ShieldCheck : Eye;
  return (
    <button
      type="button"
      data-mp-item={menuItem ? "" : undefined}
      className="rh-item"
      aria-pressed={learnerView}
      onClick={() => setViewAsLearner(!learnerView)}
    >
      <Icon size={18} aria-hidden="true" />
      {learnerView
        ? arabic
          ? "ارجع أدمن"
          : "Back to admin"
        : arabic
          ? "شوف الموقع كمتعلّم"
          : "View as learner"}
    </button>
  );
}

/** Shared blog styling, with learning and account controls on the main site. */
export function ProHeader({
  variant = "transparent",
}: { variant?: "transparent" | "solid"; tone?: "dark" | "light" } = {}) {
  const { t, i18n } = useTranslation();
  const { user, profile, isAdmin, isRealAdmin, isGolden, loading: authLoading } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  const navigate = useNavigate();
  const [menu, setMenu] = useState<OpenMenu>(null);
  const [sheet, setSheet] = useState(false);
  const sheetDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!sheet) return;
    const dialog = sheetDialog.current;
    dialog?.showModal();
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setSheet(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      dialog?.close();
    };
  }, [sheet]);
  const solid = variant === "solid";
  const arabic = i18n.language?.startsWith("ar") ?? false;
  const startLearning = arabic ? "ابدأ التعلّم" : "Start learning";
  const signIn = arabic ? "سجّل الدخول" : "Sign in";
  const setResourcesOpen = useCallback((open: boolean) => {
    setMenu((current) => (open ? "resources" : current === "resources" ? null : current));
  }, []);

  const displayName = profile?.username ?? user?.email ?? "";
  const name = profile?.full_name || displayName;
  const role = isAdmin
    ? t("cms.header.roleAdmin")
    : isGolden
      ? "Golden member"
      : t("cms.header.roleUser");

  // A new page always starts with every menu shut.
  useEffect(() => {
    setMenu(null);
    setSheet(false);
  }, [pathname]);

  async function handleLogout() {
    setMenu(null);
    setSheet(false);
    await (await getSupabase()).auth.signOut();
    navigate({ to: "/" });
  }

  const nav = (onOpen?: () => void) => (
    <>
      {user && (
        <StartLearningLink onOpen={onOpen} className="rh-link uz-header-link">
          {startLearning}
        </StartLearningLink>
      )}
      {MAIN_LINKS.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          onClick={onOpen}
          className="rh-link uz-header-link"
          aria-current={isHere(pathname, link.to) ? "page" : undefined}
        >
          {arabic ? link.ar : link.en}
        </Link>
      ))}
    </>
  );

  return (
    <>
      <TourStrip arabic={arabic} />
      {user && !authLoading && <StreakHost arabic={arabic} />}
      <header
        className={`rh-bar ${solid ? "sticky" : "rh-bar-home sticky"} z-50`}
        dir={arabic ? "rtl" : "ltr"}
      >
        <div className="rh-bar-inner uz-header-shell">
          <Link to="/" aria-label={`${BRAND_NAME} home`} className="rh-logo shrink-0">
            <UzyraWordmark size={16} />
          </Link>

          <MenuGroup
            as="nav"
            label={arabic ? "التنقل" : "Navigation"}
            className="rh-nav uz-header-nav hidden lg:flex"
            active={menu === "resources" ? "resources" : null}
            align="start"
            hoverOpen
          >
            {nav()}
            <HeaderResourcesMenu
              arabic={arabic}
              open={menu === "resources"}
              onOpenChange={setResourcesOpen}
            />
          </MenuGroup>

          <MenuGroup
            className="rh-actions hidden lg:flex"
            active={menu === "credits" || menu === "language" || menu === "account" ? menu : null}
            align="end"
          >
            {authLoading ? (
              <div aria-hidden="true" className="h-9 w-9 animate-pulse rounded-full bg-black/5" />
            ) : !user ? (
              <>
                <button
                  type="button"
                  onClick={() => openWelcome()}
                  className="rh-link uz-header-link"
                >
                  {signIn}
                </button>
                <StartLearningLink className="ub-cta">{startLearning}</StartLearningLink>
              </>
            ) : (
              <>
                <StreakBadge arabic={arabic} />
                <CreditsMeter
                  open={menu === "credits"}
                  onOpenChange={(open) => setMenu(open ? "credits" : null)}
                />
                <NewsInbox
                  open={menu === "inbox"}
                  onOpenChange={(open) => setMenu(open ? "inbox" : null)}
                />
                <LanguageMenu
                  open={menu === "language"}
                  onOpenChange={(open) => setMenu(open ? "language" : null)}
                />
                <AccountMenu
                  open={menu === "account"}
                  onOpenChange={(open) => setMenu(open ? "account" : null)}
                  arabic={arabic}
                  name={name}
                  role={role}
                  isAdmin={isAdmin}
                  isRealAdmin={isRealAdmin}
                  onLogout={handleLogout}
                />
              </>
            )}
          </MenuGroup>

          <div className="rh-actions flex lg:hidden">
            {!user && !authLoading && (
              <StartLearningLink className="ub-cta">{startLearning}</StartLearningLink>
            )}
            {user && !authLoading && <StreakBadge arabic={arabic} compact />}
            {user && !authLoading && (
              <NewsInbox
                compact
                open={menu === "inbox-phone"}
                onOpenChange={(open) => {
                  setMenu(open ? "inbox-phone" : null);
                  if (open) setSheet(false);
                }}
              />
            )}
            {user && !authLoading && (
              <LanguageMenu
                open={menu === "language-phone"}
                onOpenChange={(open) => {
                  setMenu(open ? "language-phone" : null);
                  if (open) setSheet(false);
                }}
              />
            )}
            <button
              type="button"
              aria-label={arabic ? "فتح القائمة" : "Open menu"}
              aria-expanded={sheet}
              onClick={() => {
                setMenu(null);
                setSheet((s) => !s);
              }}
              className="rh-burger"
            >
              {user ? <EmithAvatar size={34} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {sheet && (
          <dialog
            ref={sheetDialog}
            className="rh-sheet-wrap lg:hidden"
            aria-label={arabic ? "القائمة" : "Menu"}
            onCancel={() => setSheet(false)}
            onClick={(event) => {
              if (event.target === event.currentTarget) setSheet(false);
            }}
          >
            <div className="rh-card rh-sheet" aria-label="Menu">
              <button
                type="button"
                className="rh-sheet-close"
                aria-label={arabic ? "إغلاق" : "Close menu"}
                onClick={() => setSheet(false)}
              >
                <X size={18} />
              </button>
              {user ? (
                <>
                  <div className="rh-rule" />
                  <div className="rh-who">
                    <EmithAvatar size={40} />
                    <div className="min-w-0">
                      <p className="rh-who-name">{greeting(arabic, name)}</p>
                      <span className="rh-badge">{role}</span>
                    </div>
                  </div>
                  <CreditsMeter inline />
                  <Link to="/settings" search={{ section: "account" }} className="rh-item">
                    <Settings size={18} aria-hidden="true" />
                    {t("nav.settings")}
                  </Link>
                  {isRealAdmin && <LearnerViewItem arabic={arabic} learnerView={!isAdmin} />}
                  {isAdmin && (
                    <Link to="/admin" className="rh-item">
                      <LayoutGrid size={18} aria-hidden="true" />
                      {arabic ? "الإدارة" : "Admin"}
                    </Link>
                  )}
                  <div className="rh-rule" />
                  <button type="button" onClick={handleLogout} className="rh-item rh-item-danger">
                    <LogOut size={18} aria-hidden="true" />
                    {t("cms.header.logout")}
                  </button>
                </>
              ) : (
                !authLoading && (
                  <>
                    <div className="rh-rule" />
                    <button
                      type="button"
                      onClick={() => {
                        setSheet(false);
                        openWelcome();
                      }}
                      className="rh-item"
                    >
                      {signIn}
                    </button>
                  </>
                )
              )}
              <div className="rh-rule" />
              <div className="rh-sheet-links">
                {nav(() => setSheet(false))}
                <Link
                  to="/blog"
                  onClick={() => setSheet(false)}
                  className="rh-link uz-header-link"
                  aria-current={isHere(pathname, "/blog") ? "page" : undefined}
                >
                  {arabic ? "المدونة" : "Blog"}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSheet(false);
                    openUzywaTour();
                  }}
                  className="rh-link uz-header-link"
                >
                  {arabic ? "جولة بيوزيوا" : "Tour of Uzywa"}
                </button>
              </div>
            </div>
          </dialog>
        )}
      </header>
    </>
  );
}
