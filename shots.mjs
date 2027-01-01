import { chromium, webkit } from "playwright"; import fs from "node:fs"; import { gzipSync } from "node:zlib";
fs.mkdirSync("shots",{recursive:true}); const errs=[]; const url="file://"+process.cwd()+"/tests/cashback.html";
const one=async([n,kind,w,scale,o])=>{
 const b=await kind.launch();const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:scale,...o});p.on("pageerror",e=>errs.push(n+": "+e.message));
 await p.goto(url);await p.waitForTimeout(900);
 console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 const set=t=>p.evaluate(t=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=t})},t);
 if(n==="desk"||n==="calm"){if(n==="desk")await set(6000);await p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:82,fullPage:true})}
 else{const parts=[];for(const t of [700,1300,2100,3350,6000,9400]){await set(t);const r=[t];for(const i of [0,1]){r.push((await p.locator(".stage").nth(i).screenshot({type:"jpeg",quality:80})).toString("base64"));r.push((await p.locator(".card .vis").nth(i).screenshot({type:"jpeg",quality:80})).toString("base64"))}parts.push(r)}
  const q=await b.newPage({viewport:{width:1300,height:900}});for(const i of [0,1]){await q.setContent(`<body style="margin:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font:14px sans-serif">${parts.map(r=>`<div>${r[0]} ms<br><img src="data:image/jpeg;base64,${r[1+i*2]}" width="400" style="background:#555"><br><img src="data:image/jpeg;base64,${r[2+i*2]}" width="242"></div>`).join("")}`);await q.waitForTimeout(300);await q.screenshot({path:`shots/${n}-${i?"gift":"money"}.jpg`,type:"jpeg",quality:80,fullPage:true})}
  await p.locator("[data-am]").nth(0).click();await p.locator("[data-am]").nth(1).click();await set(6000);await p.screenshot({path:`shots/${n}-amharic.jpg`,type:"jpeg",quality:80,fullPage:true});
  if(n==="phone"){await p.fill("#v1","5,000,000");await p.fill("#u1","Birr in gifts every single day");await p.fill("#v0","5%");await p.fill("#u0","ON");await set(6000);await p.screenshot({path:`shots/long.jpg`,type:"jpeg",quality:80,fullPage:true});console.log("words still fit",await p.evaluate(()=>[...document.querySelectorAll(".crate")].map(b=>[b.offsetWidth,b.offsetHeight,b.scrollWidth,b.querySelectorAll("i").length])));
   await p.reload();await p.waitForTimeout(500);const html=await p.evaluate(()=>document.querySelector(".card .crate").innerHTML);console.log("bytes",html.length,gzipSync(html).length);
   const c=await p.context().newCDPSession(p);await c.send("Emulation.setCPUThrottlingRate",{rate:6});for(const i of [0,1])await p.locator("[data-again]").nth(i).click();console.log("frames a second, 6x slower",await p.evaluate(()=>new Promise(r=>{let n=0,a=performance.now(),l=a,m=0;const f=t=>{n++;m=Math.max(m,t-l);l=t;t-a<3500?requestAnimationFrame(f):r([Math.round(n/(t-a)*1000),Math.round(m)])};requestAnimationFrame(f)})))}}
 await b.close()};
await Promise.all([["desk",chromium,1200,1,{}],["phone",chromium,390,2,{}],["iphone",webkit,390,2,{}],["calm",chromium,390,2,{reducedMotion:"reduce"}]].map(one));
console.log("errors",errs);for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
