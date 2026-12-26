// Shared inline styles for Uzywa account emails.
// Email clients need inline styles — no Tailwind, no external CSS. Colours are the site's
// tokens from DESIGN.md (--pp-ink, --pp-muted, --pp-accent, --pp-grey, --pp-line).
// Dark mode: the class names below are overridden by DARK_MODE_CSS in mail apps that honour
// prefers-color-scheme (Apple Mail, iOS, Outlook for Mac); Gmail applies its own inversion.

export const INK = "#121117";
export const BODY_TEXT = "#3f3e4d";
export const MUTED = "#6a697c";
export const ACCENT = "#2b6df0";
export const ACCENT_TEXT = "#2563eb";
export const GREY = "#f4f4f8";
export const LINE = "#e6e6ee";

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";

export const DARK_MODE_CSS = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    .u-body { background-color: #0c0c10 !important; }
    .u-card { background-color: #16161c !important; border-color: #2a2a33 !important; }
    .u-ink { color: #f2f2f5 !important; }
    .u-text { color: #c9c8d4 !important; }
    .u-muted { color: #9a99ab !important; }
    .u-box { background-color: #1f1f27 !important; border-color: #2a2a33 !important; }
    .u-link { color: #8ab0ff !important; }
    .u-rule { border-top-color: #2a2a33 !important; }
  }
`;

// The outer background is left to the mail app (white, as Lovable expects), so dark mode can
// replace it through .u-body; an inline colour here would beat the dark-mode rule.
export const main = {
  fontFamily: FONT,
  margin: "0",
  padding: "32px 0 40px",
};

export const container = {
  maxWidth: "560px",
  margin: "0 auto",
  padding: "0 16px",
};

export const header = { padding: "0 4px 20px" };

export const logo = { display: "block", borderRadius: "8px" };

export const wordmark = {
  fontSize: "19px",
  fontWeight: 700 as const,
  letterSpacing: "-0.2px",
  color: INK,
  margin: "0 0 0 10px",
  lineHeight: "32px",
};

export const card = {
  backgroundColor: "#ffffff",
  border: `1px solid ${LINE}`,
  borderRadius: "16px",
  padding: "36px 32px 32px",
};

export const h1 = {
  fontSize: "24px",
  lineHeight: "1.3",
  fontWeight: 700 as const,
  letterSpacing: "-0.3px",
  color: INK,
  margin: "0 0 16px",
};

export const text = {
  fontSize: "16px",
  lineHeight: "1.6",
  color: BODY_TEXT,
  margin: "0 0 24px",
};

export const strong = { color: INK, fontWeight: 600 as const };

export const button = {
  display: "inline-block",
  backgroundColor: ACCENT,
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: 600 as const,
  lineHeight: "1",
  borderRadius: "10px",
  padding: "15px 28px",
  textDecoration: "none",
};

export const note = {
  fontSize: "14px",
  lineHeight: "1.6",
  color: MUTED,
  margin: "24px 0 0",
};

export const rule = {
  border: "none",
  borderTop: `1px solid ${LINE}`,
  margin: "28px 0 20px",
};

export const small = {
  fontSize: "13px",
  lineHeight: "1.6",
  color: MUTED,
  margin: "0 0 8px",
};

export const linkBox = {
  backgroundColor: GREY,
  border: `1px solid ${LINE}`,
  borderRadius: "8px",
  padding: "10px 12px",
  fontSize: "13px",
  lineHeight: "1.5",
  margin: "0",
  wordBreak: "break-all" as const,
};

export const link = { color: ACCENT_TEXT, textDecoration: "underline" };

export const codeBox = {
  display: "inline-block",
  backgroundColor: GREY,
  border: `1px solid ${LINE}`,
  borderRadius: "12px",
  padding: "16px 28px",
  fontSize: "30px",
  fontWeight: 700 as const,
  letterSpacing: "8px",
  color: INK,
  margin: "0",
  fontFamily: "'SF Mono', Menlo, Consolas, 'Courier New', monospace",
};

export const footer = { padding: "24px 4px 0" };

export const footerText = {
  fontSize: "12px",
  lineHeight: "1.7",
  color: MUTED,
  margin: "0",
};

export const footerLink = { color: MUTED, textDecoration: "underline" };
