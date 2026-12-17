import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth/AuthPage";

export const Route = createFileRoute("/start")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Welcome to Uzywa" },
      {
        name: "description",
        content:
          "Create your Uzywa account or sign in to speak English or German with an AI voice tutor, take short lessons and read books at your level.",
      },
      { property: "og:title", content: "Welcome to Uzywa" },
      {
        property: "og:description",
        content: "Learn a language by speaking it, a little every day.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next:
      typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//")
        ? s.next
        : undefined,
  }),
  component: StartPage,
});

function StartPage() {
  const { next } = Route.useSearch();
  return <AuthPage mode="welcome" next={next || undefined} />;
}
