import { lazy, Suspense, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { isNewAccount, languageAsked, rememberLanguageAsked } from "./language-hint-seen";
import { useLearnerChoice } from "./useLearnerChoice";
import { useUiLanguage } from "./useUiLanguage";

// The list is fetched only by the few who are asked.
const SpokenLanguageWindow = lazy(() =>
  import("./LanguageWindow").then((m) => ({ default: m.SpokenLanguageWindow })),
);

/**
 * The one question of a new account, on the page it lands on: which language do you speak? The
 * device's own language is the first row, so it is one tap; Skip, Escape or a tap outside leaves
 * the explanations in Arabic, as before, and it is not asked again. It waits for the language being
 * learned, which is picked quietly (AutoLearningLanguage), so the two never write at once.
 */
export function FirstLanguage() {
  const ui = useUiLanguage();
  const { user } = useAuth();
  const { chosen, choose } = useLearnerChoice();
  const { ready, code } = useLearningLanguage();
  const [asked, setAsked] = useState(languageAsked);
  const [picked, setPicked] = useState(false);
  const wanted = !chosen && ready && code !== null && isNewAccount(user?.created_at);
  // Once a language is picked its circle fills, then the window closes by itself.
  const open = !asked && (wanted || picked);

  const done = () => {
    rememberLanguageAsked();
    setAsked(true);
  };
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SpokenLanguageWindow
        skip
        title={ui === "ar" ? "شو لغتك؟" : "Which language do you speak?"}
        open
        onOpenChange={(next) => !next && done()}
        value={null}
        onChoose={(next) => {
          setPicked(true);
          rememberLanguageAsked();
          void choose(next);
        }}
      />
    </Suspense>
  );
}
