import { chromium } from "playwright"; import fs from "node:fs";
const out="shots"; fs.mkdirSync(out,{recursive:true}); const b=await chromium.launch(); const errs=[];
for (const [n,w] of [["desk",1330],["phone",390]]) {
  const p=await b.newPage({viewport:{width:w,height:900},deviceScaleFactor:n==="phone"?2:1.5});
  p.on("pageerror",e=>errs.push(e.message)); await p.goto("file://"+process.cwd()+"/tests/models.html"); await p.waitForTimeout(900);
  console.log(n,"sideways",await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]),await p.evaluate(()=>[...document.querySelectorAll("[data-h]")].map(e=>e.dataset.h+e.textContent)));
  const s=(name,o={})=>p.screenshot({path:`${out}/${n}-${name}.jpg`,type:"jpeg",quality:80,...o});
  await p.addStyleTag({content:".bar{position:static!important}"});
  if(n==="desk"){ await p.locator("#phones").screenshot({path:`${out}/phones-clean.jpg`,type:"jpeg",quality:85}); await p.locator("#desks").screenshot({path:`${out}/desks-clean.jpg`,type:"jpeg",quality:80});
    await p.click("#paper"); await p.locator("#desks").screenshot({path:`${out}/desks-paper.jpg`,type:"jpeg",quality:80});
    await p.click("#clean"); await p.evaluate(()=>document.querySelectorAll(".phone .view").forEach(v=>v.scrollLeft=640)); await p.waitForTimeout(300); await p.locator("#phones").screenshot({path:`${out}/phones-slid.jpg`,type:"jpeg",quality:85}); await p.evaluate(()=>scrollTo(0,0)); await s("top"); }
  else { await s("top"); await p.locator(".way").nth(1).screenshot({path:`${out}/phone-lower.jpg`,type:"jpeg",quality:85}); }
}
console.log("errors",errs); await b.close();
for (const f of fs.readdirSync(out)) console.log("FILE "+f+"\n"+fs.readFileSync(out+"/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
