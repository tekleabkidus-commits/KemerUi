import { chromium, webkit } from "playwright"; import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true}); const errs=[]; import { gzipSync } from "node:zlib";
const url="file://"+process.cwd()+"/tests/cashback.html";
for(const [n,kind,w,scale,o] of [["desk",chromium,1200,1,{}],["phone",chromium,390,2,{}],["iphone",webkit,390,2,{}],["calm",chromium,390,2,{reducedMotion:"reduce"}]]){
 const b=await kind.launch();const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:scale,...o});p.on("pageerror",e=>errs.push(n+": "+e.message));
 await p.goto(url);await p.waitForTimeout(900);
 console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 const set=t=>p.evaluate(t=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=t});return document.getAnimations().length},t);
 if(n==="desk"||n==="calm"){if(n==="desk")await set(6000);await p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:82,fullPage:true})}
 else{await set(6000);await p.screenshot({path:`shots/${n}-page.jpg`,type:"jpeg",quality:82});
  const parts=[];for(const t of [150,900,1700,2500,3350,3650,6000,9450]){await set(t);const s=await p.locator("#big").screenshot({type:"jpeg",quality:80});const c=await p.locator(".card .vis").first().screenshot({type:"jpeg",quality:80});parts.push([t,s.toString("base64"),c.toString("base64")])}
  const q=await b.newPage({viewport:{width:1240,height:900}});await q.setContent(`<body style="margin:8px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font:14px sans-serif">${parts.map(([t,s,c])=>`<div>${t} ms<br><img src="data:image/jpeg;base64,${s}" width="290"><br><img src="data:image/jpeg;base64,${c}" width="242"></div>`).join("")}`);await q.waitForTimeout(300);await q.screenshot({path:`shots/${n}-steps.jpg`,type:"jpeg",quality:82,fullPage:true});
  if(n==="phone"){const c=await p.context().newCDPSession(p);await c.send("Emulation.setCPUThrottlingRate",{rate:6});await p.click("#again");console.log("frames a second, 6x slower",await p.evaluate(()=>new Promise(r=>{let n=0,a=performance.now(),l=a,m=0;const f=t=>{n++;m=Math.max(m,t-l);l=t;t-a<3500?requestAnimationFrame(f):r([Math.round(n/(t-a)*1000),Math.round(m)])};requestAnimationFrame(f)})))}
  else{await p.click("#again");await p.waitForTimeout(5200);console.log("iphone words after 5.2s",await p.evaluate(()=>getComputedStyle(document.querySelector(".go strong")).opacity));}
  if(n==="phone")console.log("css+markup bytes",await p.evaluate(()=>money.css+money.pile).then(x=>[x.length,gzipSync(x).length]),"box",await p.evaluate(()=>{const r=document.querySelector(".card .badge").getBoundingClientRect();return[r.width,r.height]}));}
 await b.close()}
console.log("errors",errs);for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
