import { createFileRoute } from "@tanstack/react-router";
import { LanguageGate } from "@/components/language/LanguageGate";
import { ShadowingPage } from "@/components/shadowing/ShadowingPage";
import { RequireSignIn } from "@/components/study/RequireSignIn";
import { siteUrl } from "@/lib/site";

/** `subject` and `sub`: where the flashcards page sent the learner from. `set`: the open set of sessions. */
type ShadowingSearch = { subject?: string; sub?: string; set?: string };
const name = (value: unknown) =>
  (typeof value === "string" || typeof value === "number") && String(value).trim()
    ? String(value).slice(0, 200)
    : undefined;

export const Route = createFileRoute("/shadowing")({
  validateSearch: (search: Record<string, unknown>): ShadowingSearch => ({
    subject: name(search.subject),
    sub: name(search.sub),
    set: name(search.set),
  }),
  head: () => ({
    meta: [
      { title: "Shadowing — Uzywa" },
      {
        name: "description",
        content:
          "Say your own flashcards out loud: hear each one, say it back, and find out which word or sound to fix.",
      },
      { property: "og:url", content: siteUrl("/shadowing") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/shadowing") }],
  }),
  component: Page,
});

function Page() {
  const { subject, sub, set } = Route.useSearch();
  return (
    <RequireSignIn>
      <LanguageGate>
        <ShadowingPage subject={subject} sub={sub} set={set} />
      </LanguageGate>
    </RequireSignIn>
  );
}
