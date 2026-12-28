cd experiments/japanese-voice/look; python -m http.server 8099 >/dev/null 2>&1 & sleep 2
cd /tmp; npm init -y >/dev/null; npm i playwright >/dev/null 2>&1; npx playwright install --with-deps chromium >/dev/null 2>&1
cat > s.mjs <<'J'
import {chromium} from 'playwright'; import {readFileSync} from 'fs'; const b=await chromium.launch();
for (const [n,w,h,c,y] of [['phone',390,1500,'light',0],['wide',760,1100,'dark',0],['words',390,900,'light',1900]]) {const p=await b.newPage({viewport:{width:w,height:h},colorScheme:c}); p.on('pageerror',e=>console.log('ERR',e.message)); await p.goto('http://localhost:8099/index.html'); await p.waitForTimeout(2500); console.log(n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelectorAll('.row').length])); await p.evaluate(y=>scrollTo(0,y),y); await p.screenshot({path:n+'.jpg',type:'jpeg',quality:55}); const s=readFileSync(n+'.jpg').toString('base64'); for(let i=0;i<s.length;i+=4000)console.log('SHOT_'+n,s.slice(i,i+4000))}
await b.close()
J
node s.mjs
