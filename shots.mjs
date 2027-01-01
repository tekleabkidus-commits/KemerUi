import { chromium } from "playwright"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1320,height:900},deviceScaleFactor:1.2});p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("file://"+process.cwd()+"/site/index.html");await p.waitForTimeout(1200);
for(const i of [4,5]){await p.locator("#d"+i).scrollIntoViewIfNeeded();await p.waitForTimeout(1900);await p.locator("#d"+i).screenshot({path:`shots/e${i}.jpg`,type:"jpeg",quality:82})}
await p.locator(".rules").screenshot({path:"shots/rules.jpg",type:"jpeg",quality:80});
await b.close();for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
