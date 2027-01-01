import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Loader2, MailCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { RobotCheck, type RobotCheckHandle } from "@/components/auth/RobotCheck";
import { supabase } from "@/integrations/supabase/legacy-client";
import { isRobotCheckError } from "@/lib/robot-check";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsGroup, SettingsNotice, SettingsRow, SettingsWindow } from "./SettingsControls";

function PasswordField({
  id,
  value,
  onChange,
  current,
  invalid,
  busy,
  lang,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  current?: boolean;
  invalid?: boolean;
  busy?: boolean;
  lang: SettingsLang;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="settings-password">
      <input
        id={id}
        className="settings-input"
        type={show ? "text" : "password"}
        autoComplete={current ? "current-password" : "new-password"}
        value={value}
        readOnly={busy}
        aria-invalid={invalid || undefined}
        aria-describedby={
          invalid
            ? "settings-security-message"
            : id === "settings-new-password"
              ? `${id}-hint`
              : undefined
        }
        required
        minLength={current ? undefined : 6}
        onChange={(event) => onChange(event.target.value)}
        dir="ltr"
      />
      <button
        type="button"
        className="settings-icon-button"
        aria-label={
          show
            ? t(lang, "Hide password", "إخفاء كلمة المرور")
            : t(lang, "Show password", "إظهار كلمة المرور")
        }
        aria-pressed={show}
        disabled={busy}
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
export function SecuritySettings({ lang }: { lang: SettingsLang }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);
  const guard = useRef(false);
  const from = useRef<HTMLElement | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [reset, setReset] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const robot = useRef<RobotCheckHandle>(null);
  // Signed in already: send the reset link to this account's own address right here. The
  // stand-alone reset page is for signed-out visitors and sends signed-in ones back to the app.
  async function sendResetLink() {
    const email = user?.email?.trim().toLowerCase();
    if (sendingReset) return;
    setReset(null);
    if (!email) {
      setReset({
        kind: "error",
        text: t(
          lang,
          "Your account has no email address to send a reset link to.",
          "حسابك ما فيه بريد إلكتروني نبعتله رابط إعادة التعيين.",
        ),
      });
      return;
    }
    setSendingReset(true);
    try {
      const { error } = await robot.current!.run((captchaToken) =>
        supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
          captchaToken,
        }),
      );
      if (error) throw error;
      setReset({
        kind: "success",
        text: t(
          lang,
          `We sent a reset link to ${email}. Open it to choose a new password.`,
          `بعتنا رابط إعادة تعيين كلمة المرور على ${email}. افتحه واختار كلمة مرور جديدة.`,
        ),
      });
    } catch (error) {
      const detail = (error as { message?: string } | null)?.message?.toLowerCase() ?? "";
      setReset({
        kind: "error",
        text: isRobotCheckError(error as { code?: string; message?: string } | null)
          ? t(
              lang,
              "We couldn’t check that you’re not a robot. Turn off any ad blocker or VPN, then try again.",
              "ما قدرنا نتأكد إنك مش روبوت. وقّف مانع الإعلانات أو الـ VPN، وجرّب مرة ثانية.",
            )
          : /rate|seconds|too many/.test(detail)
            ? t(
                lang,
                "A reset link was sent a moment ago. Please wait a minute before asking for another.",
                "انبعت رابط قبل شوي. استنى دقيقة قبل ما تطلب رابط ثاني.",
              )
            : t(
                lang,
                "We couldn’t send the reset link. Please try again.",
                "ما قدرنا نبعت رابط إعادة التعيين. جرّب مرة ثانية.",
              ),
      });
    } finally {
      setSendingReset(false);
    }
  }
  const robotCheck = (
    <RobotCheck
      ref={robot}
      action="settings-reset"
      ask={t(
        lang,
        "Tap the box to show you’re not a robot.",
        "اضغط على المربع لنتأكد إنك مش روبوت.",
      )}
      language={lang}
      theme="light"
      lazy
    />
  );
  const resetNotice = reset && (
    <SettingsNotice id="settings-reset-message" kind={reset.kind}>
      {reset.text}
    </SettingsNotice>
  );
  const hasPassword =
    user?.app_metadata?.provider === "email" || user?.app_metadata?.providers?.includes("email");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (guard.current) return;
    setMessage(null);
    setInvalid(null);
    if (password.length < 6 || password !== confirmation) {
      setMessage({
        kind: "error",
        text:
          password !== confirmation
            ? t(lang, "The new passwords don’t match.", "كلمتا المرور الجديدتان غير متطابقتين.")
            : t(lang, "Use at least 6 characters.", "استخدم 6 أحرف على الأقل."),
      });
      const field =
        password !== confirmation ? "settings-confirm-password" : "settings-new-password";
      setInvalid(field);
      document.getElementById(field)?.focus();
      return;
    }
    guard.current = true;
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password,
        ...({ current_password: current } as Record<string, string>),
      });
      if (error) {
        const detail = error.message.toLowerCase();
        const field = /current|invalid.credentials/.test(detail)
          ? "settings-current-password"
          : "settings-new-password";
        setInvalid(field);
        document.getElementById(field)?.focus();
        setMessage({
          kind: "error",
          text: /current|invalid.credentials/.test(detail)
            ? t(lang, "Your current password isn’t correct.", "كلمة المرور الحالية غير صحيحة.")
            : /weak|pwned|breach/.test(detail)
              ? t(
                  lang,
                  "Choose a stronger password that hasn’t appeared in a data leak.",
                  "اختر كلمة مرور أقوى لم تظهر في تسريب بيانات.",
                )
              : /same/.test(detail)
                ? t(
                    lang,
                    "Choose a password different from your current one.",
                    "اختر كلمة مرور مختلفة عن الحالية.",
                  )
                : t(
                    lang,
                    "We couldn’t change your password. Please try again.",
                    "تعذّر تغيير كلمة المرور. جرّب مرة ثانية.",
                  ),
        });
      } else {
        setCurrent("");
        setPassword("");
        setConfirmation("");
        setOpen(false);
        setMessage({
          kind: "success",
          text: t(lang, "Your password has been changed.", "تم تغيير كلمة المرور."),
        });
      }
    } catch {
      setMessage({
        kind: "error",
        text: t(
          lang,
          "We couldn’t change your password. Please try again.",
          "تعذّر تغيير كلمة المرور. جرّب مرة ثانية.",
        ),
      });
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  function close() {
    setOpen(false);
    setCurrent("");
    setPassword("");
    setConfirmation("");
    setMessage(null);
    setInvalid(null);
  }
  const field = (
    id: string,
    label: string,
    value: string,
    change: (value: string) => void,
    hint?: string,
  ) => (
    <div className="settings-field">
      <label htmlFor={id} className="settings-label">
        {label}
      </label>
      <PasswordField
        id={id}
        value={value}
        onChange={(next) => {
          change(next);
          setMessage(null);
          setInvalid(null);
        }}
        invalid={invalid === id}
        current={id === "settings-current-password"}
        busy={busy}
        lang={lang}
      />
      {hint && (
        <p className="settings-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
  return (
    <SettingsGroup id="settings-security" title={t(lang, "Security", "الأمان")}>
      {hasPassword && (
        <SettingsRow
          icon={KeyRound}
          label={t(lang, "Password", "كلمة المرور")}
          value={t(lang, "Change your password", "غيّر كلمة المرور")}
          popup
          onClick={(row) => {
            from.current = row;
            setMessage(null);
            setOpen(true);
          }}
        >
          {message?.kind === "success" && (
            <SettingsNotice kind="success">{message.text}</SettingsNotice>
          )}
        </SettingsRow>
      )}
      <SettingsRow
        wrap
        icon={MailCheck}
        label={
          hasPassword
            ? t(lang, "Forgot your password?", "نسيت كلمة المرور؟")
            : t(lang, "Set a password", "حط كلمة مرور")
        }
        value={
          hasPassword
            ? t(
                lang,
                "We email you a link to choose a new one.",
                "منبعتلك رابط على بريدك تختار فيه وحدة جديدة.",
              )
            : t(
                lang,
                "You sign in with another service. We can email you a link to set a password too.",
                "إنت بتدخل بخدمة ثانية. منبعتلك رابط على بريدك لتحط كلمة مرور كمان.",
              )
        }
        end={
          <button
            type="button"
            className="settings-button settings-button-secondary"
            disabled={sendingReset}
            aria-busy={sendingReset || undefined}
            onClick={() => void sendResetLink()}
          >
            {sendingReset
              ? t(lang, "Sending…", "جاري الإرسال…")
              : t(lang, "Email me a link", "ابعتلي رابط")}
          </button>
        }
      >
        {robotCheck}
        {reset && (
          <SettingsNotice id="settings-reset-message" kind={reset.kind}>
            {reset.text}
          </SettingsNotice>
        )}
      </SettingsRow>
      <SettingsWindow
        open={open}
        from={from}
        onClose={close}
        busy={busy}
        keep={!!(current || password || confirmation)}
        title={t(lang, "Change password", "تغيير كلمة المرور")}
        lang={lang}
      >
        <form onSubmit={submit}>
          {field(
            "settings-current-password",
            t(lang, "Current password", "كلمة المرور الحالية"),
            current,
            setCurrent,
          )}
          {field(
            "settings-new-password",
            t(lang, "New password", "كلمة المرور الجديدة"),
            password,
            setPassword,
            t(
              lang,
              "At least 6 characters, and only for this account.",
              "6 أحرف على الأقل، وبس لهذا الحساب.",
            ),
          )}
          {field(
            "settings-confirm-password",
            t(lang, "Confirm new password", "تأكيد كلمة المرور الجديدة"),
            confirmation,
            setConfirmation,
          )}
          {message?.kind === "error" && (
            <p id="settings-security-message" className="settings-inline-error" role="alert">
              {message.text}
            </p>
          )}
          <button
            type="submit"
            className="settings-button settings-button-primary settings-window-save"
            disabled={busy}
          >
            {busy && <Loader2 size={16} className="settings-spinner" aria-hidden="true" />}
            {busy
              ? t(lang, "Updating…", "جاري التحديث…")
              : t(lang, "Change password", "تغيير كلمة المرور")}
          </button>
        </form>
      </SettingsWindow>
    </SettingsGroup>
  );
}
