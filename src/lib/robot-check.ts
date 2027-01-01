/**
 * Cloudflare Turnstile in the browser: loading its script, and telling its refusals from others.
 * The check itself happens on the account service, which asks Cloudflare about the token each form
 * sends. A page that cannot get a token still sends its form, so nobody is locked out while the
 * service's own switch is off; once it is on, the service answers «captcha_failed».
 */

export type TurnstileOptions = {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  language?: string;
  size?: "normal" | "flexible" | "compact";
  appearance?: "always" | "execute" | "interaction-only";
  "response-field"?: boolean;
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (code?: string) => boolean | void;
  "unsupported-callback"?: () => void;
  "before-interactive-callback"?: () => void;
  "after-interactive-callback"?: () => void;
};

export type Turnstile = {
  render: (box: HTMLElement, options: TurnstileOptions) => string | null | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

// Cloudflare asks for this exact address: a copy served from elsewhere stops working.
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_WAIT_MS = 10_000;

let loading: Promise<Turnstile> | undefined;

/** Loads Cloudflare's script once. After a failure the next call starts over. */
export function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      loading = undefined;
      reject(new Error("The robot check could not load"));
    };
    const timer = window.setTimeout(fail, SCRIPT_WAIT_MS);
    script.src = SCRIPT;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      if (!window.turnstile) return fail();
      window.clearTimeout(timer);
      resolve(window.turnstile);
    };
    document.head.append(script);
  });
  return loading;
}

/** The account service turned a request away because of the robot check, not the password. */
export function isRobotCheckError(error: { code?: string; message?: string } | null | undefined) {
  return error?.code === "captcha_failed" || /captcha/i.test(error?.message ?? "");
}
