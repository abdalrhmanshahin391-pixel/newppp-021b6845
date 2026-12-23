// «احفظ اللي تعلّمته» at the end of a lesson, in a real browser, with the real save card
// (LessonCardSave), the real flashcards storage and board, and the real review player
// (StudyPlayer). No account or database is contacted: storage is the browser's own, which is what
// the flashcards page reads and what the account sync mirrors. Checks, at phone and laptop sizes, in
// English and Arabic:
//  - a words lesson lists its words and sentences, all ticked; unticked items are not saved;
//  - a save writes only the picked cards (front and back only) into the chosen sub-subject, puts
//    that sub-subject on the board, and marks the items as saved; the rest can be saved after;
//  - nothing is ever added twice, also after a reload (everything then shows as already saved);
//  - the saved cards open in the review player: front first, back after a flip;
//  - every lesson kind (questions, films, a talk lesson, Repeat) shows its own items;
//  - no sideways scroll, no page errors.
// PRINT_PREVIEW=1 prints small JPEG copies into the log for readers who can't download artifacts.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/lesson-cards");
await mkdir(out, { recursive: true });

const FIXTURES = {
  "@tanstack/react-router": `import {createElement} from 'react';
export const Link=({to,children,...r})=>createElement('a',{href:typeof to==='string'?to:'/',...r},children);`,
  "@/components/language/useUiLanguage": `export const useUiLanguage=()=>window.__lang==='ar'?'ar':'en';`,
  "@/lib/use-card-flags": `export function useCardFlags(){return {isFlagged:()=>false,busy:false,setFlagged:async()=>{}};}`,
};

const entry = `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {setLanguageScope} from '@/lib/language-scope';
import {LessonCardSave} from '@/components/rita-lessons/LessonCardSave';
import {StudyPlayer} from '@/components/study/StudyPlayer';
import {readCards} from '@/lib/use-flashcards';
import {lessonCardFaces,quizCards,clipCards,talkLessonCards,sentenceCards} from '@/lib/lesson-cards';

// A learner of German who started in another language: the board starts empty (no sample).
setLanguageScope({active:'de',legacy:'en'});

const w=(word,meaning,article=null,example='')=>({id:word,word,article,plural:'',meaning,example,example_ar:'',emoji:'',audio:'',audio_slow:'',example_audio:'',example_audio_slow:''});
const WORDS=[w('Guten Morgen','صباح الخير'),w('Tschüss','باي'),w('Name','اسم','der','Mein Name ist Sara.'),w('Danke','شكراً'),w('Bitte','لو سمحت'),w('Entschuldigung','عفواً'),w('Freund','صاحب','der')];
const POOL=[
  {text:'Wie geht es dir?',meaning:'كيف حالك؟',focus:'',audio:'',audio_slow:'',sentence:0},
  {text:'Ich heiße Sara.',meaning:'اسمي سارة.',focus:'',audio:'',audio_slow:'',sentence:1},
  {text:'Freut mich!',meaning:'تشرفنا!',focus:'',audio:'',audio_slow:'',sentence:2},
  {text:'Bis morgen!',meaning:'لبكرا!',focus:'',audio:'',audio_slow:'',sentence:3},
];
const LESSONS={
  words:{title:'التحية والتعارف',cards:lessonCardFaces(WORDS,POOL)},
  quiz:{title:'أسئلة التحية',cards:quizCards(
    [{stem:'Was heißt «Danke»?',options:['شكراً','باي','لو سمحت']},{stem:'«Tschüss» means…',options:['Hello','Bye']}],
    [{answer:0,explanation:'Danke = شكراً'},{answer:1,explanation:null}])},
  clips:{title:'Films: at the café',cards:clipCards([
    {en:'Can I get a coffee?',ar:'ممكن قهوة؟',target:'coffee',target_ar:'قهوة'},
    {en:'Keep the change.',ar:'خلّي الباقي.',target:'change',target_ar:'الباقي'}])},
  talk:{title:'Der bestimmte Artikel',cards:talkLessonCards([{title:'der, die, das',
    table:[{left:'der Hund',right:'مذكر'},{left:'die Katze',right:'مؤنث'},{left:'das Kind',right:'محايد'}],
    examples:[{text:'Der Hund schläft.',note:'الكلب نايم.'},{text:'Das Kind spielt.',note:'الولد بيلعب.'}]}])},
  repeat:{title:'كرر',cards:sentenceCards([{en:'I like honey',ar:'أحب العسل.'},{en:'I need change',ar:'أحتاج فكة.'}])},
};

function Page(){
  const ar=window.__lang==='ar';
  const lesson=LESSONS[window.__kind];
  const [play,setPlay]=useState(null);
  return <main dir={ar?'rtl':'ltr'} style={{padding:'24px 16px 60px',maxWidth:760,margin:'0 auto'}}>
    <p style={{textAlign:'center',fontSize:14,color:'#6a697c',margin:0}}>{ar?'نتيجتك':'Your result'}</p>
    <p style={{textAlign:'center',fontSize:44,fontWeight:800,margin:'4px 0 0'}}>8 / 10</p>
    <LessonCardSave cards={lesson.cards} title={lesson.title}/>
    <button type="button" data-review style={{display:'block',margin:'20px auto 0',minHeight:44,padding:'0 18px',borderRadius:999,border:'1px solid #dcdce5',fontWeight:700}}
      onClick={()=>setPlay(readCards(ar?'كلمات الدروس':'Lesson words',lesson.title))}>Review</button>
    <StudyPlayer open={!!play} title={lesson.title} cards={play??[]} onClose={()=>setPlay(null)}/>
  </main>;
}
createRoot(document.getElementById('app')).render(<Page/>);
`;

const fixtureNames = Object.keys(FIXTURES).map((n) => n.replace(/[/@.-]/g, "\\$&"));
const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  jsx: "automatic",
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        b.onResolve({ filter: new RegExp(`^(${fixtureNames.join("|")})$`) }, (args) => ({
          path: args.path,
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, (args) => ({
          contents: FIXTURES[args.path],
          loader: "tsx",
          resolveDir: root,
        }));
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const tokens = new Set();
for (const dir of ["src/components/study", "src/components/rita-lessons", "src/components/rita"]) {
  for (const name of await readdir(resolve(root, dir))) {
    if (!name.endsWith(".tsx")) continue;
    const text = await readFile(resolve(root, dir, name), "utf8");
    for (const token of text.match(/[\w!:/.[\]#%(),+-]+/g) || []) tokens.add(token);
  }
}
const outText = (end) => bundle.outputFiles.find((f) => f.path.endsWith(end));
const css =
  compiler.build([...tokens]) +
  (outText(".css")?.text ?? "") +
  `body{margin:0;background:#fff;color:#121117}`;
const js = outText(".js").text;

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(js);
  }
  const lang = url.searchParams.get("lang") === "ar" ? "ar" : "en";
  const kind = url.searchParams.get("kind") || "words";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"><body class="edith-premium"><div id="app"></div><script>window.__lang="${lang}";window.__kind=${JSON.stringify(kind)};try{localStorage.setItem("rita_learner_language",JSON.stringify("${lang}"))}catch(e){}</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });

const shot = async (page, name, target) => {
  const el = target ? page.locator(target).first() : page;
  await el.screenshot({ path: resolve(out, `${engine}-${name}.png`) });
  if (process.env.PRINT_PREVIEW && engine === "chromium") {
    const jpg = await el.screenshot({ type: "jpeg", quality: 55 });
    console.log(`PREVIEW ${name} ${jpg.toString("base64")}`);
  }
};

const SIZES = [
  { name: "phone", width: 390, height: 844, touch: true },
  { name: "laptop", width: 1280, height: 800, touch: false },
];
const CARD = "[data-lesson-card-save]";
const SAVE = "[data-lcs-save]";
// The first suggested subject follows the site's language (lib/lesson-cards defaultLessonSubject).
const SUBJECT = { ar: "كلمات الدروس", en: "Lesson words" };
let checks = 0;

/** The cards stored for one sub-subject, read the way the flashcards page reads them. */
const stored = (page, sub) =>
  page.evaluate(
    ([subject, sub]) => {
      const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-");
      const raw = localStorage.getItem(`rita_@de_fc_${slug(subject)}_${slug(sub)}`);
      return raw ? JSON.parse(raw) : [];
    },
    [SUBJECT[page.url().includes("lang=ar") ? "ar" : "en"], sub],
  );
const boardSubs = (page) =>
  page.evaluate(
    (subject) => {
      const raw = localStorage.getItem("rita_@de_study_subjects");
      const list = raw ? JSON.parse(raw) : [];
      return (list.find((s) => s.name === subject)?.subs ?? []).map((s) => s.name);
    },
    SUBJECT[page.url().includes("lang=ar") ? "ar" : "en"],
  );

try {
  for (const size of SIZES) {
    for (const lang of ["en", "ar"]) {
      const ar = lang === "ar";
      const tag = `${size.name}-${lang}`;
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
      });
      const errors = [];
      const open = async (kind) => {
        const p = await context.newPage();
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
        await p.goto(`${origin}/?lang=${lang}&kind=${kind}`);
        await p.locator(CARD).waitFor({ state: "visible", timeout: 5000 });
        return p;
      };
      // Nothing wider than the page, and nothing inside the card wider than the card.
      const sideways = (p) =>
        p.evaluate(() => {
          const card = document.querySelector(".lcs");
          const inside = card ? card.scrollWidth > card.clientWidth + 1 : false;
          return inside || document.documentElement.scrollWidth > window.innerWidth + 1;
        });

      // A words lesson: 7 words and 4 sentences, every one ticked, the first 8 shown.
      const page = await open("words");
      const boxes = page.locator(`${CARD} input[type=checkbox]`);
      assert.equal(await boxes.count(), 8, `${tag}: the first 8 items show`);
      await page.locator(".lcs-more").click();
      assert.equal(await boxes.count(), 11, `${tag}: all 11 items after «show all»`);
      for (let i = 0; i < 11; i += 1) assert.ok(await boxes.nth(i).isChecked(), `${tag}: ticked`);
      const label = ar ? "احفظ 11 بطاقة" : "Save 11 cards";
      assert.equal((await page.locator(SAVE).textContent()).trim(), label, `${tag}: button`);
      assert.deepEqual(await stored(page, "التحية والتعارف"), [], `${tag}: nothing saved yet`);
      assert.equal(await sideways(page), false, `${tag}: no sideways scroll`);
      await shot(page, `${tag}-words`, CARD);
      checks += 15;

      // Untick a word and a sentence, then save: only the 9 picked cards are written.
      await page.locator(`${CARD} label`, { hasText: "Tschüss" }).locator("input").uncheck();
      await page.locator(`${CARD} label`, { hasText: "Bis morgen!" }).locator("input").uncheck();
      await page.locator(SAVE).click();
      await page.locator(".lcs-done").waitFor({ state: "visible", timeout: 3000 });
      let cards = await stored(page, "التحية والتعارف");
      assert.equal(cards.length, 9, `${tag}: 9 cards saved`);
      const fronts = cards.map((c) => c.front);
      assert.ok(!fronts.includes("Tschüss") && !fronts.includes("Bis morgen!"), `${tag}: unticked`);
      assert.ok(
        fronts.includes("der Name") && fronts.includes("Ich heiße Sara."),
        `${tag}: picked`,
      );
      assert.ok(
        cards.every((c) => c.id && c.front && c.back && !("kind" in c)),
        `${tag}: only id, front and back are stored`,
      );
      assert.deepEqual(await boardSubs(page), ["التحية والتعارف"], `${tag}: on the board`);
      assert.equal(await page.locator(".lcs-tag").count(), 9, `${tag}: 9 marked as saved`);
      assert.ok(
        (await page.locator(".lcs-done").textContent()).includes(
          ar ? "انحفظت 9 بطاقة" : "Saved 9 cards",
        ),
        `${tag}: says how many were saved`,
      );
      await shot(page, `${tag}-words-saved`, CARD);
      checks += 7;

      // The two left out can be saved after; the 9 are not added again.
      await page.locator(`${CARD} label`, { hasText: "Tschüss" }).locator("input").check();
      await page.locator(`${CARD} label`, { hasText: "Bis morgen!" }).locator("input").check();
      assert.equal(
        (await page.locator(SAVE).textContent()).trim(),
        ar ? "احفظ 2 بطاقة" : "Save 2 cards",
        `${tag}: only the 2 left`,
      );
      await page.locator(SAVE).click();
      cards = await stored(page, "التحية والتعارف");
      assert.equal(cards.length, 11, `${tag}: 11 cards, none twice`);
      assert.equal(new Set(cards.map((c) => c.front.toLowerCase())).size, 11, `${tag}: unique`);
      assert.equal(await page.locator(SAVE).count(), 0, `${tag}: nothing left to save`);
      checks += 4;

      // After a reload everything shows as already saved, and nothing can be added twice.
      await page.reload();
      await page.locator(CARD).waitFor({ state: "visible", timeout: 5000 });
      assert.equal(await page.locator(SAVE).count(), 0, `${tag}: no save button after reload`);
      assert.equal(await page.locator(".lcs-all-saved").count(), 1, `${tag}: all saved line`);
      assert.equal((await stored(page, "التحية والتعارف")).length, 11, `${tag}: still 11`);
      checks += 3;

      // The saved cards open in the review player: front first, back after a flip.
      await page.locator("[data-review]").click();
      const flip = page.getByRole("button", { name: "Flip card", exact: true });
      await flip.waitFor({ state: "visible", timeout: 3000 });
      assert.ok(
        (await flip.innerText()).includes("Guten Morgen"),
        `${tag}: the first card's front shows`,
      );
      assert.ok(
        !(await flip.innerText()).includes("صباح الخير"),
        `${tag}: its back is hidden before the flip`,
      );
      await page.getByRole("button", { name: "Show answer" }).click();
      await page
        .getByRole("button", { name: "Got it" })
        .waitFor({ state: "visible", timeout: 3000 });
      await page.waitForTimeout(300);
      assert.ok((await flip.innerText()).includes("صباح الخير"), `${tag}: its back shows after it`);
      await page.waitForTimeout(700);
      await shot(page, `${tag}-review`);
      await page.close();
      checks += 2;

      // Every other lesson kind shows its own items, ready to save.
      const KINDS = {
        quiz: ["أسئلة التحية", ["Was heißt «Danke»?", "«Tschüss» means…"]],
        clips: [
          "Films: at the café",
          ["coffee", "change", "Can I get a coffee?", "Keep the change."],
        ],
        talk: [
          "Der bestimmte Artikel",
          // Shown in groups: words first, then sentences.
          ["der Hund", "die Katze", "das Kind", "Der Hund schläft.", "Das Kind spielt."],
        ],
        repeat: ["كرر", ["I like honey", "I need change"]],
      };
      for (const [kind, [title, expected]] of Object.entries(KINDS)) {
        const p = await open(kind);
        const fronts = await p.locator(`${CARD} .lcs-front`).allTextContents();
        assert.deepEqual(fronts, expected, `${tag}: ${kind} items`);
        assert.equal(await sideways(p), false, `${tag}: ${kind} no sideways scroll`);
        if ((size.name === "phone") === ar) await shot(p, `${tag}-${kind}`, CARD);
        // One save from each, so every kind is known to land on the board.
        await p.locator(SAVE).click();
        await p.locator(".lcs-done").waitFor({ state: "visible", timeout: 3000 });
        assert.deepEqual(
          (await stored(p, title)).map((c) => c.front).sort(),
          [...expected].sort(),
          `${tag}: ${kind} cards saved in their own sub-subject`,
        );
        await p.close();
        checks += 3;
      }

      assert.deepEqual(errors, [], `${tag}: page errors`);
      await context.close();
    }
  }
  console.log(`Lesson cards: ${checks} checks passed (${engine}).`);
} finally {
  await browser.close();
  server.close();
}
