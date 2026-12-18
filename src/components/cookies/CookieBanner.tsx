import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { currentConsent, setConsent, type CookieChoice } from "@/lib/cookie-consent";
import "./cookie-banner.css";

const COPY = {
  en: {
    title: "Cookies on Uzywa",
    body: "We use the cookies Uzywa needs to work: keeping you signed in, remembering your language and settings, and taking payments safely. We use no advertising cookies. If you accept, we may also count visits to make the site better.",
    policy: "Privacy policy",
    accept: "Accept",
    decline: "Decline",
    now: { accepted: "Your choice now: accepted.", declined: "Your choice now: declined." },
  },
  ar: {
    title: "الكوكيز على يوزيوا",
    body: "نستعمل الكوكيز اللي يحتاجها يوزيوا ليشتغل: يبقى دخولك محفوظ، ونتذكّر لغتك وإعداداتك، والدفع يتم بأمان. ما عنا كوكيز إعلانات. إذا قبلت، ممكن كمان نعدّ الزيارات عشان نحسّن الموقع.",
    policy: "سياسة الخصوصية",
    accept: "قبول",
    decline: "رفض",
    now: { accepted: "اختيارك الحالي: قبول.", declined: "اختيارك الحالي: رفض." },
  },
} as const;

/**
 * The cookie banner: a dark card at the bottom of the page (a sheet across the bottom on phones)
 * with Accept and Decline side by side, equal in size. It is a non-modal <dialog>: the page stays
 * usable, focus is not taken, and the tour does not open by itself over it.
 */
export function CookieBanner({
  onDone,
  showChoice = false,
}: {
  onDone: (choice: CookieChoice) => void;
  /** Opened again from «Cookie settings»: say what the choice is now, so a change is a clear act. */
  showChoice?: boolean;
}) {
  const lang = useUiLanguage();
  const copy = COPY[lang];
  const [previous] = useState(() => (showChoice ? currentConsent() : null));

  const choose = (choice: CookieChoice) => {
    setConsent(choice);
    onDone(choice);
  };

  return (
    // Rendered open rather than with show(): show() moves focus into the dialog, and the banner
    // must not pull a visitor away from what they are reading or typing.
    <dialog
      open
      className="uz-cookies"
      dir={lang === "ar" ? "rtl" : "ltr"}
      aria-labelledby="uz-cookies-title"
      aria-describedby="uz-cookies-body"
    >
      <div className="uz-cookies-head">
        <span className="uz-cookies-cube" aria-hidden="true">
          <i />
          <i />
        </span>
        <h2 id="uz-cookies-title" className="uz-cookies-title">
          {copy.title}
        </h2>
      </div>
      <p id="uz-cookies-body" className="uz-cookies-body">
        {copy.body}{" "}
        <Link to="/privacy-policy" className="uz-cookies-link">
          {copy.policy}
        </Link>
      </p>
      {previous && <p className="uz-cookies-now">{copy.now[previous]}</p>}
      <div className="uz-cookies-actions">
        <button type="button" className="uz-cookies-btn" onClick={() => choose("declined")}>
          {copy.decline}
        </button>
        <button
          type="button"
          className="uz-cookies-btn uz-cookies-btn-accept"
          onClick={() => choose("accepted")}
        >
          {copy.accept}
        </button>
      </div>
    </dialog>
  );
}
