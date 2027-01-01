import { createServer } from "node:http";import { readFile, mkdir } from "node:fs/promises";
const pw=await import(process.env.PLAYWRIGHT_MODULE);const s=createServer(async(q,r)=>{try{const f=await readFile("."+new URL(q.url,"http://x").pathname);if(q.url.includes(".html"))r.setHeader("Content-Type","text/html");r.end(f)}catch{r.statusCode=404;r.end()}});
await new Promise(d=>s.listen(0,"127.0.0.1",d));const b=await pw.webkit.launch();
for(const [name,query,w,h] of [["A","v=A",1194,790],["Ao","v=A&o=0",1194,790],["Ao5","v=A&o=0",834,1100],["Adark","v=A&d=1",1194,790],["B","v=B",1194,790],["Aphone","v=A",390,760]]){const p=await b.newPage({viewport:{width:w,height:h}});await p.goto(`http://127.0.0.1:${s.address().port}/mock/mock.html?${query}`);await p.waitForTimeout(500);const j=await p.screenshot({type:"jpeg",quality:75});console.log(`PREVIEW mock-${name} ${j.toString("base64")}`)}
await b.close();s.close();
