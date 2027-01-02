import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { languageAttributes } from "@/lib/translate/answer-language";
import { useDeviceLanguages, useLearnerChoice } from "./useLearnerChoice";
import { languageAsked, rememberLanguageAsked } from "./language-hint-seen";
import "./language-window.css";

/**
 * One line above the path, for a learner who never chose their language and whose device is not in
 * Arabic (what lessons are explained in until they choose): their own language in one tap. Shown
 * until they choose or close it, never again after that.
 */
export function OwnLanguageHint() {
  const { user } = useAuth();
  const { chosen, choose, busy } = useLearnerChoice();
  const own = useDeviceLanguages()[0];
  const [seen, setSeen] = useState(languageAsked);
  if (!user || chosen || seen || !own || own.code === "ar") return null;

  const close = () => {
    setSeen(true);
    rememberLanguageAsked();
  };
  return (
    <aside className="uz-own" aria-label="Your language">
      <p>
        Lessons are explained in Arabic. Read them in{" "}
        <bdi {...languageAttributes(own.code)}>{own.native}</bdi>?
      </p>
      <div>
        <button
          type="button"
          className="uz-own-yes"
          disabled={busy}
          onClick={() => choose(own.code)}
        >
          Use {own.en}
        </button>
        <button type="button" onClick={close}>
          Not now
        </button>
      </div>
    </aside>
  );
}
