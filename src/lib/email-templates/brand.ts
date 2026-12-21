// Shared inline styles for Uzywa authentication emails.
// Email clients need inline styles — no Tailwind, no external CSS. Colours are the site's
// tokens from DESIGN.md (--pp-ink, --pp-muted, --pp-accent, --pp-grey, --uz-logo).

export const INK = "#121117";
export const MUTED = "#6a697c";
export const ACCENT = "#2b6df0";
export const ACCENT_TEXT = "#2563eb";
export const GREY = "#f4f4f8";
export const LINE = "#e6e6ee";
export const LOGO_WHITE = "#f2f2f5";

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// Lovable keeps the outer email background white.
export const main = {
  backgroundColor: "#ffffff",
  fontFamily: FONT,
  margin: "0",
  padding: "24px 0",
};

export const container = {
  maxWidth: "520px",
  margin: "0 auto",
  padding: "0 12px",
};

export const card = {
  border: `1px solid ${LINE}`,
  borderRadius: "18px",
  overflow: "hidden" as const,
};

export const header = {
  backgroundColor: INK,
  borderRadius: "17px 17px 0 0",
  padding: "20px 28px",
};

export const logo = {
  display: "block",
  borderRadius: "9px",
};

export const brandName = {
  fontSize: "20px",
  fontWeight: 800 as const,
  letterSpacing: "0.2px",
  color: LOGO_WHITE,
  margin: "0 0 0 12px",
  lineHeight: "36px",
};

export const content = {
  padding: "30px 28px 4px",
};

export const mascot = {
  display: "block",
  marginLeft: "auto",
};

export const h1 = {
  fontSize: "24px",
  lineHeight: "1.2",
  fontWeight: 800 as const,
  color: INK,
  margin: "0 0 14px",
};

export const text = {
  fontSize: "15px",
  color: MUTED,
  lineHeight: "1.6",
  margin: "0 0 22px",
};

export const small = {
  fontSize: "13px",
  color: MUTED,
  lineHeight: "1.6",
  margin: "0 0 14px",
};

export const strong = { color: INK };

export const link = { color: ACCENT_TEXT, textDecoration: "underline", wordBreak: "break-all" as const };

export const button = {
  display: "inline-block",
  backgroundColor: ACCENT,
  color: "#ffffff",
  fontSize: "15px",
  fontWeight: 700 as const,
  borderRadius: "12px",
  padding: "14px 28px",
  textDecoration: "none",
  margin: "0 0 24px",
};

export const codeBox = {
  display: "inline-block",
  backgroundColor: GREY,
  border: `2px solid ${ACCENT}`,
  borderRadius: "12px",
  padding: "14px 24px",
  fontSize: "28px",
  fontWeight: 800 as const,
  letterSpacing: "6px",
  color: INK,
  margin: "0 0 24px",
};

export const footer = {
  backgroundColor: GREY,
  borderRadius: "0 0 17px 17px",
  padding: "18px 28px",
};

export const footerText = {
  fontSize: "13px",
  color: MUTED,
  lineHeight: "1.6",
  margin: "0",
};

export const footerLink = { color: INK, fontWeight: 600 as const, textDecoration: "none" };
