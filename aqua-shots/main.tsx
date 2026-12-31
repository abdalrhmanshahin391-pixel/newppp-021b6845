import "./styles-entry.css";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import "@/i18n";
import { LanguageProvider } from "@/components/LanguageProvider";
import { pages } from "./pages";

const name = new URLSearchParams(window.location.search).get("page") ?? "courses";
const Page = pages[name]!;
const root = createRootRoute({ component: () => <Page />, notFoundComponent: () => <Page /> });
const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) } as any);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <LanguageProvider>
      <RouterProvider router={router as any} />
    </LanguageProvider>
  </QueryClientProvider>,
);
