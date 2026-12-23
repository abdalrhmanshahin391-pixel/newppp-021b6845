import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAutoLanguageFailed } from "@/components/language/AutoLearningLanguage";
import { LanguageChooserCard } from "@/components/language/LanguagePicker";
import { useAuth } from "@/hooks/useAuth";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";

/**
 * Pages that show language-specific material (flashcards, lessons, shared decks) need a learning
 * language. A new account gets one quietly (AutoLearningLanguage); for that moment the page shows
 * a calm placeholder. The chooser only appears if that first choice could not be saved.
 */
export function LanguageGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { code, ready } = useLearningLanguage();
  const failed = useAutoLanguageFailed();
  if (!user || !ready || code !== null) return <>{children}</>;
  return (
    <div className="edith-premium min-h-screen bg-white text-[var(--pp-ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-10 md:py-14">
        {failed ? (
          <LanguageChooserCard />
        ) : (
          <div role="status" aria-label="Loading" className="grid gap-3">
            <div className="h-6 w-48 animate-pulse rounded-full bg-[var(--pp-grey)]" />
            <div className="h-4 w-72 max-w-full animate-pulse rounded-full bg-[var(--pp-grey)]" />
          </div>
        )}
      </main>
    </div>
  );
}
