import { chromium, webkit, devices } from "playwright"; import fs from "node:fs";
const out="shots"; fs.mkdirSync(out,{recursive:true}); const errs=[]; const url=f=>"file://"+process.cwd()+"/tests/"+f;
const go=(p,t)=>p.evaluate(t=>{for(const a of document.getAnimations()){a.pause();a.currentTime=t*1000}},t);
async function strip(b,name,times,opt){const p=await (await b.newContext(opt)).newPage(); p.on("pageerror",e=>errs.push(name+e.message)); p.on("request",r=>{if(!/^(file|data):/.test(r.url()))errs.push("outside "+r.url())}); await p.goto(url("send.html")); await p.waitForTimeout(500);
  console.log(name,"sideways",await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.getAnimations().length]));
  for(const t of times){await go(p,t);await p.waitForTimeout(120);await p.screenshot({path:`${out}/${name}-${t}.jpg`,type:"jpeg",quality:78,fullPage:true})} return p}
const jobs=[];
jobs.push((async()=>{const b=await chromium.launch(); const p=await strip(b,"desk",[.45,1.6,3.4,4.6,5.5,6.4],{viewport:{width:1180,height:1500}}); await b.close()})());
jobs.push((async()=>{const b=await webkit.launch(); await strip(b,"iphone",[.8,4.6,6.4],{...devices["iPhone 14"],deviceScaleFactor:1.5}); await b.close()})());
jobs.push((async()=>{const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}); const p=await c.newPage(); p.on("pageerror",e=>errs.push(e.message)); await p.goto(url("private.html")); await p.waitForTimeout(400); await p.screenshot({path:out+"/private-phone.jpg",type:"jpeg",quality:60,fullPage:true});
  const s=await c.newCDPSession(p); for(const rate of [1,4,6]){await s.send("Emulation.setCPUThrottlingRate",{rate}); await p.evaluate(()=>scrollTo(0,500)); await p.waitForTimeout(300); console.log("frames sideways at slow x"+rate, await p.evaluate(()=>new Promise(r=>{let n=0,t0=performance.now();const f=()=>{n++;performance.now()-t0<2500?requestAnimationFrame(f):r(Math.round(n/2.5))};requestAnimationFrame(f)})))}
  const q=await (await b.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"})).newPage(); await q.goto(url("send.html")); await q.waitForTimeout(400); await q.screenshot({path:out+"/less-motion.jpg",type:"jpeg",quality:60});
  await b.close()})());
await Promise.all(jobs); console.log("errors",[...new Set(errs)]);
for (const f of fs.readdirSync(out)) console.log("FILE "+f+"\n"+fs.readFileSync(out+"/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
