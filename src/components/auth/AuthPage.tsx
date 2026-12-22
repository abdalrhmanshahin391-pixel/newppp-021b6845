import "./auth.css";
import { Fragment, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { AUTH_PATHS, beginAuthPage, subscribeAuthDialog, type AuthMode } from "@/lib/auth-dialog";
import { ForgotPanel, SignInPanel, SignUpPanel } from "./AuthPanels";
import { SplashField } from "@/components/language/SplashField";
import { AuthEmith } from "./AuthEmith";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { useAuthCopy } from "./auth-copy";

export type AuthStep = AuthMode | "welcome";

/** The welcome page's soft ring, in seconds (the call window rings every 1.2s). */
const RING_EVERY_S = 2.6;

/** A headline whose words rise into place one after another. */
function Rising({ text, className }: { text: string; className: string }) {
  const words = text.split(" ");
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span className="ua-word" aria-hidden="true">
            <span style={{ ["--w" as string]: i }}>{word}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </h1>
  );
}

/** Uzywa's cube, in its idle life, at the size its wrapper gives it. */
function Cube({ className, cubeRef }: { className: string; cubeRef?: Ref<HTMLSpanElement> }) {
  const levels = useRef({ input: 0, output: 0 });
  return (
    <span ref={cubeRef} className={className} aria-hidden="true">
      <RitaCube levelsRef={levels} mode="idle" label="" />
    </span>
  );
}

/**
 * The frame of every sign-in page on a black page, in the call window's look: the field of white
 * marks ringing out behind the content. The welcome page rings from Emith's round portal (where the
 * call window has Uzywa), softly on a loop. A form is the old card, dark now: one card that starts
 * with Uzywa's cube, the marks ringing out once from the cube and then holding still so nothing
 * moves while someone types. `back` is where the top bar's link goes.
 */
export function AuthFrame({
  welcome = false,
  back,
  children,
}: {
  welcome?: boolean;
  back: { to: string; search?: Record<string, string | undefined> };
  children: ReactNode;
}) {
  const { t, ar } = useAuthCopy();
  const figure = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  return (
    <div
      className={`edith-premium ua ${welcome ? "ua--welcome" : "ua--form"}`}
      dir={ar ? "rtl" : "ltr"}
    >
      <header className="rh-bar ua-top">
        <div className="rh-bar-inner uz-header-shell">
          <Link to="/" aria-label="Uzywa" className="rh-logo shrink-0">
            <UzyraWordmark size={16} />
          </Link>
          {welcome ? (
            <Link to="/" className="rh-link">
              {t.home}
            </Link>
          ) : (
            <Link to={back.to} search={back.search} className="rh-link ua-back">
              <ArrowLeft size={18} aria-hidden="true" className="rtl:rotate-180" />
              {t.back}
            </Link>
          )}
        </div>
      </header>
      <main className="ua-main">
        <SplashField
          origin={figure}
          quiet={words}
          tone="white"
          ringEvery={welcome ? RING_EVERY_S : undefined}
        />
        <section className="ua-body">
          {welcome ? (
            <div className="ua-welcome">
              <AuthEmith figureRef={figure} pose="cheer" className="ua-orb--hero" />
              <div ref={words} className="ua-welcome-words">
                {children}
              </div>
            </div>
          ) : (
            <div ref={words} className="ua-form">
              <Cube cubeRef={figure} className="ua-cube" />
              {children}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

/**
 * The welcome page and the sign-in, sign-up and reset pages. The welcome page is Emith arms up in
 * her portal, a light headline, one white pill and one dark. The forms switch
 * pages and finish through this page; sign-up asks two things per card (see SignUpPanel).
 */
export function AuthPage({ mode, next }: { mode: AuthStep; next?: string }) {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { t, ar } = useAuthCopy();
  const welcome = mode === "welcome";
  const formMode: AuthMode = welcome ? "signin" : mode;
  const [shown, setShown] = useState<AuthMode>(formMode);
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/learn";
  const search = next ? `?next=${encodeURIComponent(next)}` : "";
  const leaving = useRef(false);

  // A form page owns the flow while it is open: the forms switch pages and finish through it.
  useEffect(() => {
    if (welcome) return;
    beginAuthPage(formMode, next);
    setShown(formMode);
  }, [welcome, formMode, next]);

  useEffect(() => {
    if (welcome) return;
    const unsubscribe = subscribeAuthDialog((state) => {
      if (!state.open) {
        if (leaving.current) return;
        leaving.current = true;
        void navigate({ href: target, replace: true });
        return;
      }
      setShown(state.mode);
      if (window.location.pathname !== AUTH_PATHS[state.mode]) {
        void navigate({ href: AUTH_PATHS[state.mode] + search, replace: true });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [navigate, search, target, welcome]);

  // Already signed in: there is nothing to do here. The reset page is the exception, so a signed-in
  // learner who opens it can still have a reset link sent instead of being sent to the app.
  useEffect(() => {
    if (formMode === "forgot") return;
    if (!loading && user && !leaving.current) {
      leaving.current = true;
      void navigate({ href: target, replace: true });
    }
  }, [formMode, loading, navigate, target, user]);

  const Forward = ar ? ArrowLeft : ArrowRight;

  return (
    <AuthFrame welcome={welcome} back={{ to: "/start", search: { next } }}>
      {welcome ? (
        <>
          <Rising text={t.startHeadline} className="ua-display" />
          <div className="ua-actions">
            <Link to="/register" search={{ next }} className="ua-btn ua-btn--primary ua-go">
              {t.getStarted}
              <Forward size={20} aria-hidden="true" />
            </Link>
            <Link to="/login" search={{ next }} className="ua-btn ua-btn--ghost">
              {t.haveAccount}
            </Link>
          </div>
          <p className="ua-fine">
            {t.legalLead}{" "}
            <Link to="/terms" className="ua-link">
              {t.terms}
            </Link>{" "}
            {t.and}{" "}
            <Link to="/privacy-policy" className="ua-link">
              {t.privacy}
            </Link>
            .
          </p>
        </>
      ) : (
        <div key={shown} className="ua-panel">
          {shown === "signin" && <SignInPanel next={target} />}
          {shown === "signup" && <SignUpPanel next={target} />}
          {shown === "forgot" && <ForgotPanel />}
        </div>
      )}
    </AuthFrame>
  );
}
