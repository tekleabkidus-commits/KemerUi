import { chromium } from "playwright"; import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true}); const b=await chromium.launch(); const errs=[];
for(const [n,w] of [["desk",1200],["phone",390]]){const p=await b.newPage({viewport:{width:w,height:900}});p.on("pageerror",e=>errs.push(e.message));await p.goto("file://"+process.cwd()+"/tests/models.html");await p.waitForTimeout(800);console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));await p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:80,fullPage:true})}
console.log("errors",errs);await b.close();for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
