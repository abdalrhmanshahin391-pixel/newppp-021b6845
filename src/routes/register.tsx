import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/auth/AuthPage";

export const Route = createFileRoute("/register")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Create your Uzywa account" },
      {
        name: "description",
        content: "Create a Uzywa account with Google or your email and start learning a language.",
      },
      { property: "og:title", content: "Create your Uzywa account" },
      {
        property: "og:description",
        content: "Learn a language by speaking every day.",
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
  component: RegisterPage,
});

function RegisterPage() {
  const { next } = Route.useSearch();
  return <AuthPage mode="signup" next={next || undefined} />;
}
