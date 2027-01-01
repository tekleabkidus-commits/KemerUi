import { chromium } from "playwright"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1320,height:900},deviceScaleFactor:1.2});p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("file://"+process.cwd()+"/site/index.html");await p.waitForTimeout(1200);
await p.locator("#d5").scrollIntoViewIfNeeded();await p.waitForTimeout(300);for(const x of await p.locator("#d5 [data-k='2']").all())await x.click();await p.waitForTimeout(1700);await p.locator("#d5").screenshot({path:"shots/d5b.jpg",type:"jpeg",quality:82});
await p.click("#lang [data-v=am]");await p.click("#tone [data-v=night]");await p.waitForTimeout(900);await p.locator("#d2").screenshot({path:"shots/d2n.jpg",type:"jpeg",quality:82});
await b.close();for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
