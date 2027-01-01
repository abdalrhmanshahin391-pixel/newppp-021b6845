import { useRef, useState, type FormEvent } from "react";
import {
  AtSign,
  BadgeCheck,
  Loader2,
  Mail,
  Phone,
  Quote,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useAuth, refreshAuthProfile } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/legacy-client";
import { settingsText as t, type SettingsLang } from "@/lib/settings";
import { SettingsGroup, SettingsNotice, SettingsRow, SettingsWindow } from "./SettingsControls";

type Profile = { name: string; username: string; phone: string; bio: string };
type Field = keyof Profile;

/**
 * Settings → Account: each detail is a row with what it is now, and a window with one field to
 * change it. Saving keeps the whole profile row, as before; only the field in the window changes.
 */
export function ProfileSettings({ lang }: { lang: SettingsLang }) {
  const { user, profile, isRealAdmin, isGolden, isCommittee } = useAuth();
  const meta = user?.user_metadata ?? {};
  // What was just saved shows at once; the account's own copy arrives a moment later.
  const [saved, setSaved] = useState<Profile | null>(null);
  const now: Profile = saved ?? {
    name: profile?.full_name || meta.full_name || meta.name || "",
    username: profile?.username || meta.username || user?.email?.split("@")[0] || "",
    phone: profile?.phone || meta.phone || "",
    bio: (profile as { bio?: string } | null)?.bio || "",
  };
  const [field, setField] = useState<Field | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const guard = useRef(false);
  const from = useRef<HTMLElement | null>(null);

  const FIELDS: Record<Field, { icon: LucideIcon; label: string; add: string; hint?: string }> = {
    name: {
      icon: UserRound,
      label: t(lang, "Full name", "الاسم الكامل"),
      add: t(lang, "Add your name", "حط اسمك"),
    },
    username: {
      icon: AtSign,
      label: t(lang, "Username", "اسم المستخدم"),
      add: t(lang, "Choose a username", "اختار اسم مستخدم"),
    },
    phone: {
      icon: Phone,
      label: t(lang, "Phone number", "رقم الهاتف"),
      add: t(lang, "Add a phone number", "حط رقم هاتف"),
    },
    bio: {
      icon: Quote,
      label: t(lang, "About you", "نبذة عنك"),
      add: t(lang, "Add a few words about yourself", "احكي شوي عن حالك"),
      hint: t(
        lang,
        "Shown beside your name on decks you share.",
        "بتظهر جنب اسمك على البطاقات اللي بتشاركها.",
      ),
    },
  };

  function open(next: Field, row: HTMLElement) {
    from.current = row;
    setDraft(now[next]);
    setError(null);
    setDone(false);
    setField(next);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!user || !field || guard.current) return;
    guard.current = true;
    setBusy(true);
    setError(null);
    const next: Profile = { ...now, [field]: draft.trim() };
    try {
      if ((field === "username" || field === "phone") && next[field]) {
        const { data, error: failed } = await supabase
          .from("profiles")
          .select("id")
          .eq(field, next[field])
          .neq("id", user.id)
          .maybeSingle();
        if (failed) throw new Error("save");
        if (data) throw new Error(field);
      }
      const { error: failed } = await supabase.from("profiles").upsert(
        {
          id: user.id,
          email: user.email ?? "",
          full_name: next.name,
          username: next.username,
          // Not sent while the account's own copy is unknown, so neither is emptied by mistake.
          ...(profile || field === "phone" ? { phone: next.phone || null } : {}),
          ...(profile || field === "bio" ? { bio: next.bio || null } : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
      if (failed) {
        if (failed.code === "23505")
          throw new Error(/phone/i.test(failed.message) ? "phone" : "username");
        throw new Error("save");
      }
      setSaved(next);
      setDone(true);
      setField(null);
      await refreshAuthProfile();
    } catch (problem) {
      const code = problem instanceof Error ? problem.message : "save";
      setError(
        code === "username"
          ? t(
              lang,
              "That username is already taken. Choose another.",
              "اسم المستخدم مستخدم بالفعل. اختر اسمًا آخر.",
            )
          : code === "phone"
            ? t(lang, "That phone number is already in use.", "رقم الهاتف مستخدم بالفعل.")
            : t(
                lang,
                "Your change wasn’t saved. Please try again.",
                "ما انحفظ التغيير. جرّب مرة ثانية.",
              ),
      );
      document.getElementById("settings-field")?.focus();
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }

  const row = (key: Field) => (
    <SettingsRow
      icon={FIELDS[key].icon}
      label={FIELDS[key].label}
      value={
        now[key] ? (
          <bdi dir={key === "phone" ? "ltr" : "auto"}>{now[key]}</bdi>
        ) : (
          <span className="set-add">{FIELDS[key].add}</span>
        )
      }
      popup
      onClick={(from) => open(key, from)}
    />
  );
  const shared = {
    id: "settings-field",
    className: "settings-input",
    value: draft,
    readOnly: busy,
    "aria-label": field ? FIELDS[field].label : undefined,
    "aria-invalid": !!error,
    "aria-describedby": error ? "settings-field-error" : undefined,
  };
  return (
    <>
      <SettingsGroup title={t(lang, "Profile", "الملف الشخصي")}>
        {row("name")}
        {row("username")}
        {row("phone")}
        {row("bio")}
        <SettingsRow
          icon={Mail}
          label={t(lang, "Email address", "البريد الإلكتروني")}
          value={<bdi dir="ltr">{user?.email ?? profile?.email ?? ""}</bdi>}
          end={<span className="set-row-note">{t(lang, "For signing in", "لتسجيل الدخول")}</span>}
        />
        <SettingsRow
          icon={BadgeCheck}
          label={t(lang, "Account role", "صفة الحساب")}
          value={
            isRealAdmin
              ? t(lang, "Administrator", "مسؤول")
              : isGolden
                ? t(lang, "Golden member", "عضو ذهبي")
                : isCommittee
                  ? t(lang, "Committee member", "عضو لجنة")
                  : t(lang, "Student", "طالب")
          }
        />
      </SettingsGroup>
      {done && (
        <SettingsNotice kind="success">
          {t(lang, "Your profile has been saved.", "تم حفظ معلوماتك الشخصية.")}
        </SettingsNotice>
      )}
      <SettingsWindow
        open={field !== null}
        from={from}
        onClose={() => setField(null)}
        title={field ? FIELDS[field].label : ""}
        hint={field ? FIELDS[field].hint : undefined}
        busy={busy}
        keep={field !== null && draft !== now[field]}
        lang={lang}
      >
        <form onSubmit={save}>
          {field === "bio" ? (
            <>
              <textarea
                {...shared}
                className="settings-input settings-textarea"
                maxLength={240}
                dir="auto"
                onChange={(event) => setDraft(event.target.value)}
              />
              <p className="settings-hint settings-count" dir="ltr" aria-hidden="true">
                {draft.length} / 240
              </p>
            </>
          ) : (
            <input
              {...shared}
              type={field === "phone" ? "tel" : "text"}
              autoComplete={field === "phone" ? "tel" : field === "username" ? "username" : "name"}
              autoCapitalize={field === "username" ? "none" : undefined}
              dir={field === "phone" ? "ltr" : "auto"}
              maxLength={field === "phone" ? 30 : field === "username" ? 80 : 150}
              required={field === "username"}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
              }}
            />
          )}
          {error && (
            <p id="settings-field-error" className="settings-inline-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="settings-button settings-button-primary settings-window-save"
            disabled={busy || (field !== null && draft.trim() === now[field] && !!profile)}
          >
            {busy && <Loader2 size={16} className="settings-spinner" aria-hidden="true" />}
            {busy ? t(lang, "Saving…", "جاري الحفظ…") : t(lang, "Save", "احفظ")}
          </button>
        </form>
      </SettingsWindow>
    </>
  );
}
