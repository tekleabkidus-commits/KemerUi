import { chromium, webkit } from "playwright"; import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true}); const errs=[]; const url="file://"+process.cwd()+"/tests/sets/index.html";
const one=async([n,kind,w,scale,o])=>{
 const b=await kind.launch();const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:scale,...o});p.on("pageerror",e=>errs.push(n+": "+e.message));p.on("requestfailed",r=>errs.push(n+" "+r.url().slice(-60)));
 await p.goto(url);await p.waitForTimeout(1200);
 console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 const set=t=>p.evaluate(t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t}),t);
 if(n==="calm"||n==="phone"){await set(6500);await p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:70,fullPage:true})}
 if(n==="desk"){await set(6500);for(const i of [0,1,2,3]){const v=p.locator(".view").nth(i);await v.scrollIntoViewIfNeeded();await p.waitForTimeout(200);await v.evaluate(e=>e.scrollLeft=9999);await p.waitForTimeout(300);await v.screenshot({path:`shots/desk-row${i}.jpg`,type:"jpeg",quality:82})}
  await set(4400);await p.locator(".closer").nth(1).screenshot({path:"shots/part-large.jpg",type:"jpeg",quality:82})}
 if(n==="iphone"||n==="phone"){const names=["cash","cut","pile","slide"],loc=[p.locator(".closer").nth(0).locator(".stage"),...[0,1,2].map(k=>p.locator(".closer").nth(1).locator(".stage").nth(k))],rows=names.map(()=>[]),T=[400,1300,1900,2350,2800,3500,4600,6500];
  for(const t of T){await set(t);for(let k=0;k<4;k++)rows[k].push((await loc[k].screenshot({type:"jpeg",quality:80})).toString("base64"))}
  const q=await b.newPage({viewport:{width:1500,height:600}});await q.setContent(`<body style="margin:6px;font:13px sans-serif">${rows.map((r,k)=>`<div style="display:flex;gap:5px">${r.map((x,j)=>`<div>${names[k]} ${T[j]}<br><img src="data:image/jpeg;base64,${x}" width="180"></div>`).join("")}</div>`).join("")}`);await q.waitForTimeout(300);await q.screenshot({path:`shots/${n}-steps.jpg`,type:"jpeg",quality:84,fullPage:true});await q.close();
  /* the mix buttons */
  const g=p.locator('[data-mix="5"]');await g.nth(2).click();await g.nth(0).click();await g.nth(1).click();await p.waitForTimeout(600);await set(3400);const v=p.locator(".view").first();await v.screenshot({path:`shots/${n}-mix.jpg`,type:"jpeg",quality:82});console.log("mixed",n,JSON.stringify(await g.allInnerTexts()));
  for(const k of [0,1])await p.locator("[data-am]").nth(k).click();await p.waitForTimeout(200);await set(4600);await p.locator(".closer").nth(1).screenshot({path:`shots/${n}-am.jpg`,type:"jpeg",quality:78})}
 if(n==="phone"){await p.reload();await p.waitForTimeout(800);const c=await p.context().newCDPSession(p);await c.send("Emulation.setCPUThrottlingRate",{rate:6});for(const y of [0,1000,3300]){await p.evaluate(y=>scrollTo(0,y),y);await p.waitForTimeout(400);console.log("frames a second, 6x slower",y,JSON.stringify(await p.evaluate(()=>new Promise(r=>{let n=0,a=performance.now(),l=a,m=0;const f=t=>{n++;m=Math.max(m,t-l);l=t;t-a<3000?requestAnimationFrame(f):r([Math.round(n/(t-a)*1000),Math.round(m)])};requestAnimationFrame(f)}))))}}
 await b.close()};
await Promise.all([["desk",chromium,1200,1.5,{}],["phone",chromium,390,2,{}],["iphone",webkit,390,2,{}],["calm",chromium,390,1,{reducedMotion:"reduce"}]].map(one));
console.log("errors",errs);for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
