/**
 * The one place for the site's public identity: its name, domain, address and support email.
 *
 * Every page title, canonical link, sitemap, legal page, email link and server callback reads
 * from here, so renaming or moving the site is a change to this file (plus public/robots.txt,
 * which is static and checked against SITE_URL by site.test.ts). Do not hard-code the domain
 * anywhere else.
 */
export const SITE_NAME = "Uzywa";
export const SITE_DOMAIN = "uzywa.com";
export const SITE_URL = `https://${SITE_DOMAIN}`;
export const SUPPORT_EMAIL = `support@${SITE_DOMAIN}`;

/** An absolute address on this site, for canonical links, social previews and callbacks. */
export function siteUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
