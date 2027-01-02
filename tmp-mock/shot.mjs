import {pathToFileURL} from "node:url";import {resolve} from "node:path";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));const b=await chromium.launch();
for(const n of ["d1","d2","d3"]){const p=await b.newPage({viewport:{width:1194,height:777},deviceScaleFactor:1.5});await p.goto(pathToFileURL(resolve("tmp-mock/"+n+".html")).href);await p.waitForTimeout(500);console.log("PREVIEW mock-"+n+" "+(await p.screenshot({type:"jpeg",quality:80})).toString("base64"))}
await b.close();