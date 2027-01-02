import {pathToFileURL} from "node:url";import {resolve} from "node:path";import {readdirSync} from "node:fs";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));const b=await chromium.launch();
for(const f of readdirSync("tmp-mock").filter(f=>f.endsWith(".html"))){const p=await b.newPage({viewport:{width:1194,height:777},deviceScaleFactor:1.5});await p.goto(pathToFileURL(resolve("tmp-mock/"+f)).href);await p.waitForTimeout(500);console.log("PREVIEW mock-"+f[0]+" "+(await p.screenshot({type:"jpeg",quality:80})).toString("base64"))}
await b.close();