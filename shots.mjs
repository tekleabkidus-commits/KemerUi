import { chromium } from "playwright"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1420,height:900},deviceScaleFactor:2});p.on("requestfailed",r=>console.log("FAILED",r.url()));p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("file://"+process.cwd()+"/tests/site/index.html");await p.waitForTimeout(700);await p.screenshot({path:"shots/all.jpg",type:"jpeg",quality:88,fullPage:true});await b.close();
for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
