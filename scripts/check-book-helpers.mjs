// Emith's beginner tools in the book reader (Dec 19 2026), offline, with the real pieces: the wheel
// (RadialMenu with the book's own items from book-ring.ts), the two pills at the top of a page
// (PageHelpPills: «ترجم الصفحة» and «فهّمني الصفحة») and Emith's column (BookRitaColumn) showing
// a «فهّمني», a «كلمة كلمة» and a «فهّمني الصفحة» answer as the server sends them. No account,
// database or AI is contacted. Checks, on a phone and a laptop:
//  - the wheel has four big slices (فهّمني، كلمة كلمة، ترجملي، معنى ونطق) and the small buttons
//    (flashcards, highlight) under it; a long sentence dims «معنى ونطق» and keeps «فهّمني»;
//  - a paragraph of 1000 characters still opens «فهّمني» and «ترجملي», not «كلمة كلمة»;
//  - both pills show, in one row on a 390px phone, with their costs (١٠ and ٣);
//  - «Explain it» in English on six words, on one and on a long paragraph: every highlighted word has its own row, and
//    nothing else does, on a phone and an iPad;
//  - the answers show as tidy sheets (titles, a words table, examples), with no raw marker;
//  - no sideways scroll, no page errors, no remote requests.
// Saves screenshots to output/book-helpers. PRINT_PREVIEW=1 prints small JPEG copies into the log.
// Run: PLAYWRIGHT_MODULE=… node scripts/check-book-helpers.mjs   (--serve to open it by hand)
import assert from "node:assert/strict";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { createServer } from "node:http";

const root = process.cwd();
const out = resolve(root, "output/book-helpers");
await mkdir(out, { recursive: true });

const GIST = `يعني: هايدي ركضت بسرعة لفوق الجبل.
[[SHEET]]
# الفكرة ببساطة
- هايدي بنت صغيرة، وهون كانت مبسوطة كثير.
- ركضت لفوق الجبل لأنها بدها توصل لبيت جدّها.
# كلمات لازم تعرفها
| الكلمة | المعنى |
| lief | ركضت |
| schnell | بسرعة |
| den Berg hinauf | لفوق الجبل (مع بعض) |
! lief هي laufen بس بالماضي: يعني «ركضت» مش «بتركض».`;

const EACH = `يعني: هايدي ركضت بسرعة لفوق الجبل.
[[SHEET]]
| الكلمة | المعنى |
| Heidi | هايدي (اسم البنت) |
| lief | ركضت |
| schnell | بسرعة |
| den Berg | الجبل |
| hinauf | لفوق |`;

const PAGE = `هالصفحة عن: هايدي بتطلع الجبل وبتشوف بيت جدّها أول مرة.
[[SHEET]]
# شو صار بالصفحة
- هايدي وخالتها ديته طلعوا من القرية الصبح بكير.
- الطريق كان طويل، وهايدي تعبت من الشمس.
- شلحت أواعيها الثقيلة وصارت تركض.
- بالآخر شافت بيت خشب صغير فوق الجبل.
# أهم الكلمات
| الكلمة | المعنى |
| der Berg | الجبل |
| die Hütte | بيت خشب صغير |
| müde | تعبان |
| heiß | حامي |
| laufen | يركض |
| der Großvater | الجد |
# جمل مهمة من الصفحة
= Heidi **lief** schnell den Berg hinauf. — هايدي ركضت بسرعة لفوق الجبل.
= Oben stand eine kleine **Hütte**. — فوق كان في بيت خشب صغير.
! Hütte مش أي بيت: هو بيت صغير من خشب بالجبل.`;

// «Explain it» on what a learner selected, in English as the site is now: the model's own
// lines (asked Dec 27 2026), made into the lesson by the site's own code. `rows` is how many
// words the table must teach.
const PICKED = [
  {
    quote: "El teléfono estuvo callado tanto tiempo",
    rows: 6,
    lines: `El | the | small word before "teléfono"
teléfono | phone | a thing you use to talk far away
estuvo | was | from "estar", it tells how it was before
callado | silent | not making any sound
tanto | so long | shows a big amount of something
tiempo | time | how long something lasts

WORD FOR WORD: the phone was silent so long time
TOGETHER: The phone stayed quiet for a very long time.`,
  },
  {
    quote: "estuvo",
    rows: 0,
    lines: `estuvo | was | from "estar" (to be), it already happened`,
  },
  {
    quote:
      "Contó la historia sin adornos, como quien abre un reloj y enseña las piezas. Su mujer había muerto. Pilar quería que él vendiera la casa y se fuera a vivir con ella. Él dijo que no. Ella insistió.",
    rows: 18,
    lines: `Contó | told | from "contar" (to tell), past action
la | the | small word before "historia"
historia | story | a tale you hear or read
sin | without | takes away what comes after
adornos | decorations | things that make something pretty
como | like | shows a comparison
quien | who | a person doing something
abre | opens | from "abrir" (to open), present action
un | a | small word before "reloj"
reloj | clock | a thing that tells time
y | and | joins two actions together
enseña | shows | from "enseñar" (to show), present action
las | the | small word before "piezas"
piezas | pieces | parts of something
Su | his | shows who owns "mujer"
mujer | wife | a woman married to him
había | had been | from "haber" (to have), past state
muerto | dead | from "morir" (to die), finished

TOGETHER: He told the story plainly, like someone opening a clock and showing its parts. His wife was dead.`,
  },
];

const LONG = "Heidi lief schnell den Berg hinauf, und die Sonne war heiß. ".repeat(17).trim();

const entry = `
import React,{useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {RadialMenu} from './src/components/rita-study/RadialMenu';
import {Highlighter} from 'lucide-react';
import {bookRingItems} from './src/components/books/reader/book-ring';
import {PageHelpPills} from './src/components/books/reader/PageHelpPills';
import {I18nextProvider} from 'react-i18next';
import {createUiI18n} from './src/i18n';
import {wordLessonAnswer} from './src/lib/book-word-lesson';
import {BookRitaColumn} from './src/components/books/reader/BookRitaColumn';
import './src/components/rita-study/study-meaning.css';
import './src/components/books/reader/book-reader.css';
const q=new URLSearchParams(location.search);
const view=q.get('view')||'wheel';
const quote=q.get('quote')||'Heidi lief schnell den Berg hinauf.';
const highlight={id:'highlight',label:'ظلّل',Icon:Highlighter,color:'250 204 21',more:true};
function Wheel(){
  const box=useRef(null),orb=useRef(null);
  const items=[...bookRingItems({picked:{quote}}),highlight];
  return <div ref={box} className="edith-premium" style={{position:'relative',height:'100vh',background:'#fff'}} dir="rtl">
    <button ref={orb} className="st-orb" data-state="armed" style={{position:'absolute',left:'50%',top:'62%',width:56,height:56,marginLeft:-28,marginTop:-28,borderRadius:999,background:'#18171c'}} aria-label="إيمث"/>
    <RadialMenu open containerRef={box} orbRef={orb} orbKey="qa" items={items} quote={quote} meta="صفحة 12 · جملة"
      hasSelection hint="حدّد كلمة أو جملة من الصفحة، وبعدين اكبس على الدائرة." canReport={false} busy={false}
      sound={false} autoFocus={false} onToggleSound={()=>{}} onPick={(id)=>{window.qaPicked=id}} onReport={()=>{}}
      onClear={()=>{}} onMoveOrb={()=>{}} onPinOrb={()=>{}} onResetOrb={()=>{}} onClose={()=>{}}/>
  </div>;
}
function Pills(){
  const [arabic,setArabic]=useState(false);
  const ready=q.has('ready');
  return <div className="bkr" style={{position:'relative',height:'100vh',background:'#efefef'}}>
    <div style={{margin:'0 auto',maxWidth:640,height:'100%',background:'#fff',padding:'80px 28px',fontFamily:'Georgia,serif',fontSize:18,lineHeight:1.7}} dir="ltr">
      <h2 style={{fontSize:24,marginBottom:16}}>Zum Großvater</h2>
      <p>${LONG.slice(0, 420)}</p>
    </div>
    <PageHelpPills translation={ready?'ready':null} showArabic={arabic} onShowArabic={setArabic}
      onTranslate={()=>{window.qaTranslate=(window.qaTranslate||0)+1}} explaining={q.has('explaining')}
      onExplain={()=>{window.qaExplain=(window.qaExplain||0)+1}}/>
  </div>;
}
function Column(){
  const answers=[
    {id:'1',label:'فهّمني',quote:'Heidi lief schnell den Berg hinauf.',page:12,state:'done',text:${JSON.stringify(GIST)}},
    {id:'2',label:'كلمة كلمة',quote:'Heidi lief schnell den Berg hinauf.',page:12,state:'done',text:${JSON.stringify(EACH)}},
    {id:'3',label:'فهّمني الصفحة',quote:'Heidi und Dete stiegen am frühen Morgen…',page:12,state:'done',text:${JSON.stringify(PAGE)}},
  ];
  const shown=q.has('empty')?[]:answers;
  return <div className="st-reply-pane" style={{position:'relative',height:'100vh',display:'flex',flexDirection:'column',background:'#fff'}} dir="rtl">
    <BookRitaColumn answers={shown} hint="حدّد كلمة أو جملة من الصفحة، وبعدين اكبس على الدائرة." onRetry={()=>{}}/>
  </div>;
}
function Picked(){
  const answers=${JSON.stringify(PICKED)}.map((a,i)=>({id:String(i),label:'Explain it',page:5,state:'done',quote:a.quote,text:wordLessonAnswer(a.lines,a.quote,true)}));
  return <div style={{display:'flex',height:'100vh',background:'#efefef'}} dir="ltr">
    <div className="st-reply-pane" style={{position:'relative',flex:'1 1 0',minWidth:0,display:'flex',flexDirection:'column',background:'#fff'}}>
      <BookRitaColumn answers={answers} hint="Select a word or a sentence on the page, then tap the circle." onRetry={()=>{}}/>
    </div>
    {innerWidth>=768&&<div style={{flex:'1 1 0',margin:16,padding:'48px 40px',background:'#fff',fontFamily:'Georgia,serif',fontSize:18,lineHeight:1.9}}>
      <h2 style={{fontSize:26,marginBottom:20}}>Capítulo 3: Pilar</h2>
      <p><mark style={{background:'#dbe6fd'}}>El teléfono estuvo callado tanto tiempo</mark> que Clara pensó que se había cortado.</p>
      <p>—Pilar es mi hija —dijo él—. Hace seis años que no nos hablamos.</p>
    </div>}
  </div>;
}
// In Arabic, as these pictures have always been (the pills follow the site's language). The site
// itself is always English now, so the Arabic words are set directly, not through LanguageProvider.
createRoot(document.getElementById('app')).render(<I18nextProvider i18n={createUiI18n(view==='picked'?'en':'ar')}>{view==='picked'?<Picked/>:view==='pills'?<Pills/>:view==='column'?<Column/>:<Wheel/>}</I18nextProvider>);
`;

const result = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/*", "/media/*", "/sounds/*"],
  loader: { ".woff2": "file" },
  assetNames: "assets/fonts/[name]",
  publicPath: "/",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-boundaries",
      setup(b) {
        b.onResolve({ filter: /\?url$/ }, (args) => ({ path: args.path, namespace: "asset-url" }));
        b.onLoad({ filter: /.*/, namespace: "asset-url" }, () => ({
          contents: 'export default "/offline-asset";',
        }));
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|\.functions$|[\\/]supabase[\\/](legacy-client|lazy)$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
          contents: path.endsWith("react-start")
            ? "export const useServerFn=f=>f;export const createServerFn=()=>{const c={middleware:()=>c,inputValidator:()=>c,validator:()=>c,handler:()=>async()=>({ok:false})};return c};"
            : /supabase/.test(path)
              ? "export const supabase={};export async function getLegacySupabase(){return {}}"
              : "export default {};",
          loader: "js",
        }));
      },
    },
  ],
});

const outText = (end) => result.outputFiles.find((file) => file.path.endsWith(end));
const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
for (const dir of [
  "src/components/books/reader",
  "src/components/rita-study",
  "src/components/rita",
])
  for (const name of await readdir(resolve(root, dir)))
    if (name.endsWith(".tsx"))
      for (const token of (await readFile(resolve(root, dir, name), "utf8")).match(
        /[\w!:/.[\]#%(),+-]+/g,
      ) ?? [])
        candidates.add(token);
const css = compiler.build([...candidates]) + (outText(".css")?.text ?? "");
const fonts = new Map(
  result.outputFiles
    .filter((file) => file.path.endsWith(".woff2"))
    .map((file) => [file.path.split(sep).pop(), file.contents]),
);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(outText(".js").text);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      res.setHeader("Content-Type", "font/woff2");
      return res.end(fonts.get(name) ?? (await readFile(resolve(root, "src/assets/fonts", name))));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname !== "/") {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script>try{localStorage.setItem('uzyra-study-sound','off');localStorage.setItem('rita_learner_language',location.search.includes('view=picked')?'en':'ar')}catch{}</script><script src="/client.js"></script></body></html>`,
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4182 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log(`Book helpers preview: ${origin}/?view=wheel | pills | column | picked`);
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
const sizes = [
  [390, 844],
  [1280, 800],
];
const preview = async (page, name) => {
  const png = await page.screenshot({ fullPage: false });
  await writeFile(resolve(out, `${engine}-${name}.png`), png);
  if (process.env.PRINT_PREVIEW) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 50 });
    console.log(`PREVIEW ${engine}-${name} ${jpg.toString("base64")}`);
  }
};
async function open(path, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  const remote = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
  });
  await page.goto(origin + path);
  await page.evaluate(() => document.fonts.ready);
  return {
    page,
    async done(name) {
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
        `${name}: no sideways scroll`,
      );
      assert.deepEqual(errors, [], `${name}: page errors`);
      assert.deepEqual(remote, [], `${name}: remote requests`);
      await page.close();
    },
  };
}
const enabled = (page, id) =>
  page
    .locator(`[data-service="${id}"]`)
    .first()
    .evaluate((el) => !el.disabled && el.getAttribute("aria-disabled") !== "true");

try {
  // «Explain it» on what was selected, on a phone, an iPad upright and an iPad on its side.
  for (const [width, height] of [
    [390, 844],
    [820, 1180],
    [1194, 834],
  ]) {
    const name = `picked-${width}`;
    const { page, done } = await open("/?view=picked", width, height);
    const answers = page.locator(".uz-rc-rita");
    await answers.nth(PICKED.length - 1).waitFor();
    await page.waitForTimeout(600);
    assert.doesNotMatch(await page.locator(".uz-rc-chat").innerText(), /\[\[SHEET\]\]/, name);
    for (const [i, { rows }] of PICKED.entries())
      assert.equal(await answers.nth(i).locator("tbody tr").count(), rows, `${name}: words ${i}`);
    const cut = await page.locator(".uz-rc-rita td.is-label").evaluateAll((cells) =>
      cells
        .filter((cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
        })
        .map((cell) => cell.textContent),
    );
    assert.deepEqual(cut, [], `${name}: a word is cut in two`);
    await page
      .locator(".uz-rc-you")
      .first()
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(300);
    await preview(page, `${name}-first`);
    await answers.nth(PICKED.length - 1).evaluate((el) => el.scrollIntoView({ block: "end" }));
    await page.waitForTimeout(300);
    await preview(page, `${name}-last`);
    await done(name);
  }
  for (const [width, height] of sizes) {
    // The wheel on a short sentence: four slices, two small buttons, all usable but highlight's.
    {
      const name = `wheel-sentence-${width}`;
      const { page, done } = await open("/?view=wheel", width, height);
      await page.locator(".st-wheel-more .st-more").first().waitFor();
      await page.waitForTimeout(700);
      const slices = await page
        .locator(".st-wheel [data-service]:not(.st-more)")
        .evaluateAll((els) => els.map((el) => el.getAttribute("data-service")));
      assert.deepEqual(slices, ["gist", "each_word", "translate", "meaning"], `${name}: slices`);
      const extras = await page
        .locator(".st-wheel-more [data-service]")
        .evaluateAll((els) => els.map((el) => el.getAttribute("data-service")));
      assert.deepEqual(extras, ["make_cards", "highlight"], `${name}: small buttons`);
      for (const id of ["gist", "each_word", "translate"])
        assert.equal(await enabled(page, id), true, `${name}: ${id} works on a sentence`);
      await preview(page, name);
      // The slice's own label (the middle of its box is the circle, under the wheel's centre).
      await page.locator('[data-service="gist"] .st-wedge-in').first().click();
      assert.equal(await page.evaluate(() => window.qaPicked), "gist", `${name}: «فهّمني» picks`);
      await done(name);
    }
    // A paragraph (about 1000 characters): «فهّمني» and «ترجملي» still work, «كلمة كلمة» does not.
    {
      const name = `wheel-paragraph-${width}`;
      const { page, done } = await open(
        `/?view=wheel&quote=${encodeURIComponent(LONG)}`,
        width,
        height,
      );
      await page.locator(".st-wheel-more .st-more").first().waitFor();
      await page.waitForTimeout(700);
      assert.equal(await enabled(page, "gist"), true, `${name}: gist on a paragraph`);
      assert.equal(await enabled(page, "translate"), true, `${name}: translate on a paragraph`);
      assert.equal(await enabled(page, "each_word"), false, `${name}: no word by word`);
      assert.equal(await enabled(page, "meaning"), false, `${name}: no meaning`);
      await done(name);
    }
    // The two pills, one row on a phone, with their costs.
    for (const state of ["", "&ready&explaining"]) {
      const name = `pills${state ? "-ready" : ""}-${width}`;
      const { page, done } = await open(`/?view=pills${state}`, width, height);
      await page.locator(".bkr-explain-go").waitFor();
      await page.waitForTimeout(400);
      const boxes = await page
        .locator(".bkr-trans > *")
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
      await preview(page, name + "-first");
      assert.equal(boxes.length, 2, `${name}: two pills`);
      assert.ok(Math.abs(boxes[0] - boxes[1]) < 2, `${name}: one row`);
      if (!state) {
        assert.match(await page.locator(".bkr-explain-go").innerText(), /فهّمني الصفحة\s*٣ طلبات/);
        assert.match(
          await page.locator(".bkr-trans-go").first().innerText(),
          /ترجم الصفحة\s*١٠ طلبات/,
        );
        await page.locator(".bkr-explain-go").click();
        assert.equal(await page.evaluate(() => window.qaExplain), 1, `${name}: explain pressed`);
      } else {
        assert.equal(await page.locator(".bkr-explain-go").isDisabled(), true, `${name}: busy`);
        assert.match(await page.locator(".bkr-explain-go").innerText(), /عم تشرح/);
      }
      await preview(page, name);
      await done(name);
    }
    // Emith's column with the three answers as sheets.
    {
      const name = `column-${width}`;
      const { page, done } = await open("/?view=column", width, height);
      await page.locator(".uz-rc-rita").nth(2).waitFor();
      await page.waitForTimeout(600);
      const text = await page.locator(".uz-rc-chat").innerText();
      assert.doesNotMatch(text, /\[\[SHEET\]\]/, `${name}: no raw marker`);
      for (const part of [
        "الفكرة ببساطة",
        "كلمات لازم تعرفها",
        "شو صار بالصفحة",
        "أهم الكلمات",
        "جمل مهمة من الصفحة",
      ])
        assert.ok(text.includes(part), `${name}: ${part}`);
      assert.ok((await page.locator(".uz-rc-chat table").count()) >= 3, `${name}: words tables`);
      await page.locator(".uz-rc-rita").first().scrollIntoViewIfNeeded();
      await preview(page, `${name}-gist`);
      await page
        .locator(".uz-rc-rita")
        .nth(2)
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.waitForTimeout(300);
      await preview(page, `${name}-page`);
      await done(name);
    }
    {
      const name = `column-empty-${width}`;
      const { page, done } = await open("/?view=column&empty", width, height);
      await page.locator(".uz-rcb-steps").waitFor();
      assert.match(await page.locator(".uz-rcb-steps").innerText(), /فهّمني · كلمة كلمة · ترجملي/);
      await page.waitForTimeout(1200);
      await preview(page, name);
      await done(name);
    }
  }
  console.log(`Book helpers check passed (${engine}). Screenshots in ${out}`);
} finally {
  await browser.close();
  server.close();
}
