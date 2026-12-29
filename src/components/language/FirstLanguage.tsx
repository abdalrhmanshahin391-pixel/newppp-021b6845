import { lazy, Suspense, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";
import { isNewAccount, languageAsked, rememberLanguageAsked } from "./language-hint-seen";
import { useLearnerChoice } from "./useLearnerChoice";

// The list is fetched only by the few who are asked.
const LanguageSheet = lazy(() =>
  import("./LanguageSheet").then((m) => ({ default: m.LanguageSheet })),
);

/**
 * The one question of a new account, on the page it lands on: which language do you speak? The
 * device's own language is the first row, so it is one tap; Skip, Escape or a tap outside leaves
 * the explanations in Arabic, as before, and it is not asked again. It waits for the language being
 * learned, which is picked quietly (AutoLearningLanguage), so the two never write at once.
 */
export function FirstLanguage() {
  const { user } = useAuth();
  const { chosen, choose } = useLearnerChoice();
  const { ready, code } = useLearningLanguage();
  const [asked, setAsked] = useState(languageAsked);
  const [picked, setPicked] = useState(false);
  const wanted = !chosen && ready && code !== null && isNewAccount(user?.created_at);
  // Once a language is picked the list says hello in it, then closes by itself.
  const open = !asked && (wanted || picked);

  const done = () => {
    rememberLanguageAsked();
    setAsked(true);
  };
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <LanguageSheet
        firstTime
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
