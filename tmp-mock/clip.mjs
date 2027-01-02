// Frames of the real page with time in our hands, then an mp4.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const b = await chromium.launch();
const print = (name, buf) => { const t = buf.toString("base64"); for (let i = 0; i < t.length; i += 120000) console.log(`PART ${name} ${t.slice(i, i + 120000)}`); };
{
  const p = await b.newPage({ viewport: { width: 1194, height: 777 }, deviceScaleFactor: 2 });
  await p.goto(pathToFileURL(resolve("tmp-mock/b.html")).href); await p.waitForTimeout(400);
  print("orbit.jpg", await p.screenshot({ type: "jpeg", quality: 84 }));
}
const p = await b.newPage({ viewport: { width: 1194, height: 777 }, deviceScaleFactor: 1.5 });
await p.clock.install({ time: new Date("2027-01-02T14:20:00+03:00") });
await p.goto(process.env.PAGE);
await p.locator(".lh-sheet").first().waitFor();
await p.clock.runFor(1500);
await p.evaluate(() => document.fonts.ready);
await p.clock.pauseAt(new Date("2027-01-02T14:20:30+03:00"));
await mkdir("/tmp/frames", { recursive: true });
let n = 0; const STEP = 40;
const frame = async () => {
  await p.clock.runFor(STEP);
  await p.evaluate((step) => { for (const a of document.getAnimations()) { a.__t = a.__t === undefined ? 0 : a.__t + step; a.pause(); const end = a.effect.getComputedTiming().endTime; if (a.__t >= end) a.finish(); else a.currentTime = a.__t; } }, STEP);
  await p.screenshot({ path: `/tmp/frames/${String(n++).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
};
const hold = async (k) => { for (let i = 0; i < k; i++) await frame(); };
await hold(50);
for (const id of ["lesson", "today", "talk"]) {
  await p.evaluate((i) => document.querySelector(`[data-sheet="${i}"] .lh-edge`).click(), id);
  await hold(id === "talk" ? 50 : 45);
}
await b.close();
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "25", "-i", "/tmp/frames/%04d.jpg", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-crf", "23", "-movflags", "+faststart", "/tmp/clip.mp4"]);
print("clip.mp4", await readFile("/tmp/clip.mp4"));
console.log("frames", n);
