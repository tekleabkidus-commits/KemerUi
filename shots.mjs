import { chromium, webkit } from "playwright"; import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true}); const errs=[]; const url="file://"+process.cwd()+"/tests/sets/index.html";
const one=async([n,kind,w,scale,o])=>{
 const b=await kind.launch();const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:scale,...o});p.on("pageerror",e=>errs.push(n+": "+e.message));p.on("requestfailed",r=>errs.push(n+" "+r.url().slice(-60)));
 await p.goto(url);await p.evaluate(()=>document.querySelectorAll("img").forEach(i=>i.loading="eager"));await p.waitForTimeout(1200);
 console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 const set=t=>p.evaluate(t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t}),t);
 await set(n==="desk"?2600:6500);
 if(n==="calm"||n==="phone")await p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:72,fullPage:true});
 if(n==="desk"||n==="iphone")for(const i of [0,1,2]){const v=p.locator(".view").nth(i);if(n==="desk")await v.screenshot({path:`shots/desk-set${i+1}.jpg`,type:"jpeg",quality:84});
  else for(const k of [0,1])  {await v.evaluate((e,k)=>{e.scrollLeft=k*560},k);await p.waitForTimeout(150);await v.screenshot({path:`shots/iphone-set${i+1}-${k}.jpg`,type:"jpeg",quality:80})}}
 if(n==="desk"){await set(6500);for(const i of [0,1,2])await p.locator(".view").nth(i).screenshot({path:`shots/desk-set${i+1}-words.jpg`,type:"jpeg",quality:84});await set(4200);await p.locator(".closer").nth(3).screenshot({path:"shots/edit.jpg",type:"jpeg",quality:84})}
 if(n==="phone"){await p.reload();await p.waitForTimeout(800);const c=await p.context().newCDPSession(p);await c.send("Emulation.setCPUThrottlingRate",{rate:6});for(const y of [0,900,2400]){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(400);console.log("frames a second, 6x slower",y,JSON.stringify(await p.evaluate(()=>new Promise(r=>{let n=0,a=performance.now(),l=a,m=0;const f=t=>{n++;m=Math.max(m,t-l);l=t;t-a<3000?requestAnimationFrame(f):r([Math.round(n/(t-a)*1000),Math.round(m)])};requestAnimationFrame(f)}))))}}
 await b.close()};
await Promise.all([["desk",chromium,1200,1.5,{}],["phone",chromium,390,2,{}],["iphone",webkit,390,2,{}],["calm",chromium,390,2,{reducedMotion:"reduce"}]].map(one));
console.log("errors",errs);for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
