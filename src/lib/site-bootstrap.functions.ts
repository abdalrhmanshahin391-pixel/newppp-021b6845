import { createServerFn } from "@tanstack/react-start";
import { SITE_LANGUAGE, type UiLanguage } from "./ui-language";

export type SettingsRow = Record<string, string | number | boolean | null>;

export type BootstrapPayload = {
  language: UiLanguage;
  settings: SettingsRow | null;
  siteImages: Record<string, string>;
};

/**
 * Server-side fetch of the global datasets every page needs (theme settings) so the first HTML frame is already correct.
 * Public data is a bundled snapshot, so cold renders cannot wake the database.
 */
export const getSiteBootstrap = createServerFn({ method: "GET" }).handler(
  async (): Promise<BootstrapPayload> => {
    // The site is always English; an old Arabic cookie no longer changes the first frame.
    const language = SITE_LANGUAGE;
    try {
      const { loadSiteBootstrap } = await import("./site-bootstrap.server");
      return { ...(await loadSiteBootstrap()), language };
    } catch {
      return { settings: null, siteImages: {}, language };
    }
  },
);
