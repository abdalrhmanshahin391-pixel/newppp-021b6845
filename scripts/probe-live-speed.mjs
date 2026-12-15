// Measures the live site (signed out) the way a visitor meets it: a desktop browser, an iPhone and
// an iPad, each with the device's "reduce motion" setting off and on, plus a desktop on a slow
// network. It only reads public pages and prints what it saw; it never signs in or submits.
import { writeFile, mkdir } from "node:fs/promises";

const { chromium, webkit, devices } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const BASE = (process.env.PROBE_BASE ?? "https://uzywa.com").replace(/\/$/, "");
const PAGES = ["/", "/books", "/pricing", "/learn", "/blog", "/about"];
const CLICKS = ["/books", "/pricing", "/learn"];

const watchScript = () => {
  window.__probe = { longTasks: [], firstAnim: null };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.__probe.longTasks.push({
          start: Math.round(e.startTime),
          ms: Math.round(e.duration),
        });
    }).observe({ type: "longtask", buffered: true });
  } catch {}
  const tick = () => {
    try {
      if (
        !window.__probe.firstAnim &&
        document.getAnimations().some((a) => a.playState === "running")
      )
        window.__probe.firstAnim = Math.round(performance.now());
    } catch {}
    if (!window.__probe.firstAnim) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // Count animation frames and canvas drawing, so a still canvas shows as zero.
  window.__probe.raf = 0;
  window.__probe.draws = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => ((window.__probe.raf += 1), cb(t)));
  const count = (proto, names) => {
    if (!proto) return;
    for (const name of names) {
      const orig = proto[name];
      if (typeof orig !== "function") continue;
      proto[name] = function (...args) {
        window.__probe.draws += 1;
        return orig.apply(this, args);
      };
    }
  };
  count(window.CanvasRenderingContext2D?.prototype, [
    "clearRect",
    "fillRect",
    "drawImage",
    "fill",
    "stroke",
    "putImageData",
  ]);
  count(window.WebGLRenderingContext?.prototype, ["drawArrays", "drawElements"]);
  count(window.WebGL2RenderingContext?.prototype, [
    "drawArrays",
    "drawElements",
    "drawArraysInstanced",
    "drawElementsInstanced",
  ]);
};

// Frames and canvas drawing per second at a few scroll positions of the page.
async function motion(page) {
  const spots = [];
  for (const fraction of [0, ".uz-intro-canvas", 0.3, 0.5]) {
    if (typeof fraction === "string") {
      // Scroll like a person: in steps, so the card's scroll-driven growth sees each position.
      await page.evaluate(async (sel) => {
        const el = document.querySelector(sel);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const goal = window.scrollY + r.top - (innerHeight - r.height) / 2;
        const from = window.scrollY;
        for (let i = 1; i <= 12; i += 1) {
          window.scrollTo(0, from + ((goal - from) * i) / 12);
          await new Promise((done) => setTimeout(done, 80));
        }
      }, fraction);
      await page.waitForTimeout(1500);
    } else {
      await page.evaluate(
        (f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f),
        fraction,
      );
    }
    await page.waitForTimeout(600);
    const a = await page.evaluate(() => ({
      raf: window.__probe.raf,
      draws: window.__probe.draws,
      t: performance.now(),
    }));
    await page.waitForTimeout(2000);
    const b = await page.evaluate(() => ({
      raf: window.__probe.raf,
      draws: window.__probe.draws,
      t: performance.now(),
      css: [
        ...new Set(
          document
            .getAnimations()
            .filter((x) => x.playState === "running")
            .map((x) => x.animationName || x.constructor.name),
        ),
      ].slice(0, 12),
      canvases: [...document.querySelectorAll("canvas")]
        .filter((c) => {
          const r = c.getBoundingClientRect();
          return r.bottom > 0 && r.top < innerHeight && r.width > 0;
        })
        .map(
          (c) =>
            `${c.className || c.parentElement?.className || "canvas"}`.slice(0, 40) +
            ` ${c.width}x${c.height} top=${Math.round(c.getBoundingClientRect().top)}`,
        ),
      film: document.querySelector("[data-film]")?.getAttribute("data-film") ?? null,
    }));
    const s = (b.t - a.t) / 1000;
    spots.push({
      at: fraction,
      fps: Math.round((b.raf - a.raf) / s),
      drawsPerSec: Math.round((b.draws - a.draws) / s),
      css: b.css,
      canvases: b.canvases,
    });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  return spots;
}

async function sample(page) {
  return page.evaluate(async () => {
    const nav = performance.getEntriesByType("navigation")[0];
    const res = performance.getEntriesByType("resource");
    const slow = res
      .map((r) => ({
        url: r.name.replace(location.origin, ""),
        ms: Math.round(r.duration),
        start: Math.round(r.startTime),
        kb: Math.round((r.transferSize || r.encodedBodySize || 0) / 1024),
        type: r.initiatorType,
      }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 12);
    const kb = (f) =>
      Math.round(
        res.filter(f).reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) / 1024,
      );
    const canvases = [...document.querySelectorAll("canvas")];
    const hashes = async () =>
      canvases.slice(0, 3).map((c) => {
        try {
          const d = c.toDataURL("image/png");
          let h = 0;
          for (let i = 0; i < d.length; i += 97) h = (h * 31 + d.charCodeAt(i)) | 0;
          return h;
        } catch {
          return null;
        }
      });
    const before = await hashes();
    await new Promise((r) => setTimeout(r, 700));
    const after = await hashes();
    const anims = document.getAnimations();
    return {
      ttfb: nav ? Math.round(nav.responseStart) : null,
      htmlKb: nav ? Math.round((nav.transferSize || nav.encodedBodySize || 0) / 1024) : null,
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      requests: res.length,
      jsKb: kb((r) => /\.m?js(\?|$)/.test(r.name)),
      cssKb: kb((r) => /\.css(\?|$)/.test(r.name)),
      fontKb: kb((r) => /\.woff2?(\?|$)/.test(r.name)),
      imgKb: kb((r) => /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/.test(r.name)),
      mediaKb: kb((r) => /\.(mp4|webm|glb|mp3|m4a)(\?|$)/.test(r.name)),
      otherHosts: [
        ...new Set(res.map((r) => new URL(r.name).host).filter((h) => h !== location.host)),
      ],
      slow,
      longTasks: window.__probe?.longTasks ?? [],
      longTaskTotal: (window.__probe?.longTasks ?? []).reduce((s, t) => s + t.ms, 0),
      firstRunningAnimation: window.__probe?.firstAnim ?? null,
      runningAnimations: anims.filter((a) => a.playState === "running").length,
      pausedAnimations: anims.filter((a) => a.playState === "paused").length,
      canvases: canvases.length,
      canvasesMoving: before.filter((h, i) => h !== null && h !== after[i]).length,
      reduceMotionSeen: matchMedia("(prefers-reduced-motion: reduce)").matches,
    };
  });
}

async function run(label, browserType, contextOptions, opts = {}) {
  const browser = await browserType.launch();
  const context = await browser.newContext({ ...contextOptions, serviceWorkers: "block" });
  await context.addInitScript(watchScript);
  const out = { label, pages: [], clicks: [], errors: [], failed: [], slowRequests: [] };
  const page = await context.newPage();
  page.on("pageerror", (e) => out.errors.push(String(e.message).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && out.errors.push(m.text().slice(0, 200)));
  page.on(
    "response",
    (r) => r.status() >= 400 && out.failed.push(`${r.status()} ${r.url().slice(0, 160)}`),
  );
  page.on("requestfailed", (r) =>
    out.failed.push(`${r.url().slice(0, 140)} ${r.failure()?.errorText}`),
  );
  const started = new Map();
  page.on("request", (r) => started.set(r, Date.now()));
  page.on("requestfinished", (r) => {
    const ms = Date.now() - (started.get(r) ?? Date.now());
    if (ms > 2500) out.slowRequests.push(`${ms}ms ${r.method()} ${r.url().slice(0, 160)}`);
  });
  if (opts.slow && browserType === chromium) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  for (const path of opts.pages ?? PAGES) {
    const t0 = Date.now();
    let settled = true;
    try {
      await page.goto(BASE + path, { waitUntil: "load", timeout: 150_000 });
      await page
        .waitForLoadState("networkidle", { timeout: 30_000 })
        .catch(() => (settled = false));
    } catch (e) {
      out.errors.push(`goto ${path}: ${String(e.message).slice(0, 160)}`);
      continue;
    }
    const wall = Date.now() - t0;
    await page.waitForTimeout(1500);
    out.pages.push({ path, wallMs: wall, networkIdle: settled, ...(await sample(page)) });
  }
  // In-app page changes, as a click on a link.
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 150_000 }).catch(() => {});
  await page.waitForTimeout(3000);
  if (!opts.slow)
    out.motion = await motion(page).catch((e) => [{ error: String(e.message).slice(0, 160) }]);
  for (const path of opts.clicks ?? CLICKS) {
    const link = page.locator(`a[href="${path}"]`).first();
    if (!(await link.count())) {
      out.clicks.push({ path, note: "no link on this page" });
      await page.goto(BASE + "/", { waitUntil: "load" }).catch(() => {});
      continue;
    }
    const t0 = Date.now();
    try {
      await link.evaluate((a) => a.click());
      await page.waitForURL((u) => u.pathname === path, { timeout: 60_000 });
      const urlMs = Date.now() - t0;
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
      out.clicks.push({ path, urlChangedMs: urlMs, settledMs: Date.now() - t0 });
    } catch (e) {
      out.clicks.push({ path, error: String(e.message).slice(0, 160) });
    }
    await page.goBack({ waitUntil: "load" }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  await browser.close();
  return out;
}

const runs = [];
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const iphone = devices["iPhone 14 Pro"] ?? devices["iPhone 13"];
const ipad = devices["iPad Pro 11"] ?? devices["iPad (gen 7)"];
const plan = [
  ["Desktop Chrome", chromium, desktop],
  ["Desktop Chrome, reduce motion on", chromium, { ...desktop, reducedMotion: "reduce" }],
  ["iPhone Safari", webkit, iphone],
  ["iPhone Safari, reduce motion on", webkit, { ...iphone, reducedMotion: "reduce" }],
  ["iPad Safari", webkit, ipad],
  ["Desktop Safari", webkit, desktop],
  [
    "Desktop Chrome, slow network + slow CPU",
    chromium,
    desktop,
    { slow: true, pages: ["/", "/books"], clicks: ["/books"] },
  ],
];
for (const [label, type, options, opts] of plan) {
  try {
    runs.push(await run(label, type, options, opts));
  } catch (e) {
    runs.push({ label, crashed: String(e.message).slice(0, 300) });
  }
}

await mkdir("output/live-speed", { recursive: true });
await writeFile("output/live-speed/result.json", JSON.stringify(runs, null, 2));
const lines = [`# Live speed probe: ${BASE}`, ""];
for (const r of runs) {
  lines.push(`## ${r.label}`);
  if (r.crashed) {
    lines.push(`crashed: ${r.crashed}`, "");
    continue;
  }
  lines.push(
    "| page | wall | ttfb | DCL | load | req | js KB | css KB | font KB | img KB | media KB | long tasks ms | anims | canvases moving |",
  );
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const p of r.pages)
    lines.push(
      `| ${p.path} | ${p.wallMs}${p.networkIdle ? "" : "*"} | ${p.ttfb} | ${p.domContentLoaded} | ${p.load} | ${p.requests} | ${p.jsKb} | ${p.cssKb} | ${p.fontKb} | ${p.imgKb} | ${p.mediaKb} | ${p.longTaskTotal} | ${p.runningAnimations}/${p.pausedAnimations} first@${p.firstRunningAnimation} | ${p.canvasesMoving}/${p.canvases} rm=${p.reduceMotionSeen} |`,
    );
  lines.push("", "Clicks: " + JSON.stringify(r.clicks));
  if (r.motion)
    lines.push(
      "",
      "Home motion (fps, canvas draws/s, running CSS animations, canvases in view):",
      ...r.motion.map((m) => `- ${JSON.stringify(m)}`),
    );
  if (r.slowRequests.length)
    lines.push("", "Slow requests:", ...r.slowRequests.slice(0, 15).map((s) => `- ${s}`));
  if (r.failed.length)
    lines.push("", "Failed:", ...[...new Set(r.failed)].slice(0, 15).map((s) => `- ${s}`));
  if (r.errors.length)
    lines.push("", "Errors:", ...[...new Set(r.errors)].slice(0, 15).map((s) => `- ${s}`));
  const home = r.pages[0];
  if (home) {
    lines.push(
      "",
      `Slowest files on ${home.path}:`,
      ...home.slow.map((s) => `- ${s.ms}ms @${s.start} ${s.kb}KB ${s.url.slice(0, 140)}`),
    );
    lines.push("", `Other hosts: ${home.otherHosts.join(", ")}`);
  }
  lines.push("");
}
const text = lines.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY)
  await writeFile(process.env.GITHUB_STEP_SUMMARY, text, { flag: "a" });
