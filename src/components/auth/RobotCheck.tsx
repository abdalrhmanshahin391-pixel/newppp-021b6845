import "./robot-check.css";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { loadTurnstile, type Turnstile } from "@/lib/robot-check";
import { ROBOT_CHECK_SITE_KEY } from "@/lib/robot-check-key";

/** How long a form waits for a check that is still working before it goes on without it. */
const WAIT_MS = 12_000;
/** How long it waits for the person's tap once Cloudflare shows its box. */
const TAP_WAIT_MS = 120_000;
/** Cloudflare's tokens last 300 seconds; an older one (a phone that slept) is not worth sending. */
const TOKEN_LIFE_MS = 280_000;

export type RobotCheckHandle = {
  /**
   * Sends a form with the check's token, then starts a fresh check, because a token works once.
   * Without a Site Key, or when the check cannot run, the form goes with no token and the account
   * service decides (see `isRobotCheckError`).
   */
  run: <T>(send: (captchaToken: string | undefined) => Promise<T>) => Promise<T>;
};

type Check = {
  api?: Turnstile;
  id?: string;
  started: boolean;
  asking: boolean;
  /** The last try ended without an answer, so the next form starts a new one. */
  broken: boolean;
  token?: string;
  tokenAt: number;
  waiting: ((token: string | undefined) => void)[];
};

const newCheck = (): Check => ({
  started: false,
  asking: false,
  broken: false,
  tokenAt: 0,
  waiting: [],
});

/**
 * «You're not a robot», by Cloudflare Turnstile. It works in the background while the person fills
 * the form, and most people never see it. Only when Cloudflare is unsure does its box appear, with
 * `ask` above it, and one tap is enough. `lazy` waits for the first `run` before loading anything.
 */
export function RobotCheck({
  ref,
  action,
  ask,
  language,
  theme = "dark",
  lazy = false,
}: {
  ref: Ref<RobotCheckHandle>;
  action: string;
  ask: string;
  language: "ar" | "en";
  theme?: "light" | "dark" | "auto";
  lazy?: boolean;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const check = useRef<Check>(newCheck());
  const [asking, setAsking] = useState(false);
  const [filled, setFilled] = useState(false);

  function settle(token: string | undefined) {
    for (const done of check.current.waiting.splice(0)) done(token);
  }

  function showAsk(on: boolean) {
    check.current.asking = on;
    setAsking(on);
  }

  function start() {
    const now = check.current;
    if (now.started || !ROBOT_CHECK_SITE_KEY) return;
    now.started = true;
    const failed = () => {
      now.broken = true;
      showAsk(false);
      settle(undefined);
    };
    loadTurnstile()
      .then((api) => {
        // The page moved on while the script was loading.
        if (check.current !== now || !box.current) return;
        now.api = api;
        now.id =
          api.render(box.current, {
            sitekey: ROBOT_CHECK_SITE_KEY,
            action,
            theme,
            language,
            // Cloudflare's wide box needs 300px; a very narrow phone gets the small one.
            size:
              (wrapper.current?.parentElement?.clientWidth ?? 300) < 300 ? "compact" : "flexible",
            appearance: "interaction-only",
            "response-field": false,
            callback: (token) => {
              now.token = token;
              now.tokenAt = Date.now();
              now.broken = false;
              showAsk(false);
              if (now.waiting.length) {
                now.token = undefined;
                settle(token);
              }
            },
            "expired-callback": () => {
              now.token = undefined;
            },
            "before-interactive-callback": () => showAsk(true),
            "after-interactive-callback": () => showAsk(false),
            "unsupported-callback": failed,
            "error-callback": () => {
              failed();
              // Handled here: the form says what to do next.
              return true;
            },
          }) ?? undefined;
      })
      .catch(() => {
        now.started = false;
        if (check.current === now) failed();
      });
  }

  /** A fresh check. The box goes away first, and comes back only if Cloudflare asks again. */
  function renew() {
    const now = check.current;
    now.token = undefined;
    now.broken = false;
    if (now.api && now.id) {
      showAsk(false);
      now.api.reset(now.id);
    } else {
      start();
    }
  }

  function take(): Promise<string | undefined> {
    const now = check.current;
    if (!ROBOT_CHECK_SITE_KEY) return Promise.resolve(undefined);
    if (now.token && Date.now() - now.tokenAt < TOKEN_LIFE_MS) {
      const token = now.token;
      now.token = undefined;
      return Promise.resolve(token);
    }
    if (now.token || now.broken) renew();
    else start();
    return new Promise((resolve) => {
      const began = Date.now();
      let over = false;
      const done = (token: string | undefined) => {
        if (over) return;
        over = true;
        window.clearInterval(watch);
        now.waiting = now.waiting.filter((other) => other !== done);
        resolve(token);
      };
      const watch = window.setInterval(() => {
        if (Date.now() - began > (now.asking ? TAP_WAIT_MS : WAIT_MS)) done(undefined);
      }, 500);
      now.waiting.push(done);
      if (now.asking) wrapper.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  useImperativeHandle(ref, () => ({
    async run(send) {
      const now = check.current;
      const token = await take();
      try {
        return await send(token);
      } finally {
        if (check.current === now) renew();
      }
    },
  }));

  useEffect(() => {
    const now = newCheck();
    check.current = now;
    if (!lazy) start();
    return () => {
      settle(undefined);
      if (now.api && now.id) now.api.remove(now.id);
      check.current = { ...newCheck(), started: true };
    };
    // One widget for the life of the form; its language and theme do not change under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cloudflare's box makes its own room, whatever it has to say.
  useEffect(() => {
    const inner = box.current;
    if (!inner || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => setFilled(inner.offsetHeight > 4));
    watch.observe(inner);
    return () => watch.disconnect();
  }, []);

  // A person who has already pressed the button must see the box they are asked to tap.
  useEffect(() => {
    if (asking && check.current.waiting.length)
      wrapper.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [asking]);

  if (!ROBOT_CHECK_SITE_KEY) return null;
  return (
    <div ref={wrapper} className="robot-check" data-open={asking || filled || undefined}>
      {asking && (
        <p className="robot-check-ask" role="status">
          {ask}
        </p>
      )}
      <div ref={box} />
    </div>
  );
}
