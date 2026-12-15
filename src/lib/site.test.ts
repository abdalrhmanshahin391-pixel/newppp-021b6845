// Keeps the site's name and domain in one place (src/lib/site.ts), so the old RitaJet name or
// domain cannot creep back into pages, meta tags or emails one file at a time.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_DOMAIN, SITE_URL, SUPPORT_EMAIL, siteUrl } from "./site.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|mjs|css|html|json)$/.test(name) && !/\.test\.(ts|tsx|mjs)$/.test(name)
      ? [path]
      : [];
  });
}

/**
 * Old-name references that must stay for now, each with its reason. Anything else that says
 * RitaJet fails this test.
 */
const ALLOWED_OLD_NAME = [
  // Deployed Modal apps and the Pipecat Cloud agent are named this; renaming needs a redeploy.
  /--ritajet-(voice|guides)-[a-z-]+\.modal\.run/,
  /ritajet-voice-v3(-secrets)?/,
  // Read once and moved to the new key, so nobody loses their saved language.
  /ritajet_(learning|active|legacy)_language/,
  // People archives exported before the rename can still be restored.
  /"ritajet\.people"/,
  // Banner rows saved with the old absolute link (see the SQL note in the pull request).
  /https:\/\/www\.ritajet\.com\/offers/,
  // Email can only be sent from a domain verified in Lovable Cloud email.
  /SENDER_DOMAIN = "ritajet\.com"/,
  // Voice workers accept uzywa.com only after their next deploy.
  /"https:\/\/ritajet\.com\/api\/rita-v3\/session\/end"/,
  // Turns old saved copy that says RitaJet into the current name.
  /Rita\(\?:Jet\|X\)/,
];

describe("site identity", () => {
  test("builds addresses from the one domain", () => {
    assert.equal(SITE_URL, `https://${SITE_DOMAIN}`);
    assert.equal(SUPPORT_EMAIL, `support@${SITE_DOMAIN}`);
    assert.equal(siteUrl("/pricing"), `${SITE_URL}/pricing`);
    assert.equal(siteUrl("terms"), `${SITE_URL}/terms`);
  });

  test("robots.txt points at this site's sitemap", () => {
    const robots = readFileSync(join(ROOT, "public", "robots.txt"), "utf8");
    assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
  });

  test("no source file hard-codes the domain or says RitaJet", () => {
    const problems: string[] = [];
    for (const file of sourceFiles(join(ROOT, "src"))) {
      const name = relative(ROOT, file);
      if (name === "src/lib/site.ts") continue;
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (line.includes(SITE_DOMAIN))
            problems.push(`${name}:${i + 1} hard-codes ${SITE_DOMAIN}`);
          if (/rita[ _-]?jet/i.test(line) && !ALLOWED_OLD_NAME.some((ok) => ok.test(line)))
            problems.push(`${name}:${i + 1} says RitaJet`);
        });
    }
    assert.deepEqual(problems, []);
  });
});
