import { chromium } from "playwright"; import fs from "node:fs";
const out="shots"; fs.mkdirSync(out,{recursive:true}); const b=await chromium.launch(); const url=f=>"file://"+process.cwd()+"/tests/"+f; const errs=[];
const p=await b.newPage({viewport:{width:1180,height:1240}}); p.on("pageerror",e=>errs.push(e.message)); await p.goto(url("send.html")); await p.waitForTimeout(300);
for(const t of [4.6,5.2,5.7,6.4,8.4]){await p.evaluate(t=>{for(const a of document.getAnimations()){a.pause();a.currentTime=t*1000}},t);await p.waitForTimeout(80);await p.screenshot({path:`${out}/x-${t}.jpg`,type:"jpeg",quality:78})}
const q=await (await b.newContext({viewport:{width:1180,height:1240},reducedMotion:"reduce"})).newPage(); await q.goto(url("private.html")); await q.waitForTimeout(400); await q.screenshot({path:out+"/x-still.jpg",type:"jpeg",quality:78}); await b.close(); console.log("errors",errs);
for (const f of fs.readdirSync(out)) console.log("FILE "+f+"\n"+fs.readFileSync(out+"/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
