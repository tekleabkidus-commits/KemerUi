import { chromium, webkit } from "playwright"; import fs from "node:fs"; import http from "node:http"; import path from "node:path"; import { gzipSync } from "node:zlib";
fs.mkdirSync("shots",{recursive:true}); const errs=[];
const srv=http.createServer((q,r)=>{const f=path.join("tests/sets",decodeURIComponent(q.url.split("?")[0]).replace(/\/$/,"/index.html"));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}const b=fs.readFileSync(f),h=f.endsWith("html");r.writeHead(200,{"content-type":h?"text/html":"image/webp",...(h?{"content-encoding":"gzip"}:{})});r.end(h?gzipSync(b):b)}).listen(8123);
const url="http://127.0.0.1:8123/";
const one=async([n,kind,w,scale,o])=>{
 const b=await kind.launch();const p=await b.newPage({viewport:{width:w,height:844},deviceScaleFactor:scale,...o});p.on("pageerror",e=>errs.push(n+": "+e.message));
 const got=[];p.on("response",async r=>{if(r.url().endsWith(".webp"))got.push([path.basename(r.url()),fs.statSync("tests/sets/img/"+path.basename(r.url())).size])});
 const sum=()=>Math.round(got.reduce((a,x)=>a+x[1],0)/1024)+" KB in "+got.length+" pictures";
 await p.goto(url);await p.waitForTimeout(1200);
 console.log("sideways",n,await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]));
 const set=t=>p.evaluate(t=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=t}),t);
 if(n==="phone"){console.log("bytes at opening:",sum());const v=p.locator(".view").first();await v.scrollIntoViewIfNeeded();for(let x=0;x<2000;x+=150){await v.evaluate((e,x)=>e.scrollLeft=x,x);await p.waitForTimeout(60)}await p.waitForTimeout(400);console.log("bytes after sliding one row to its end:",sum())}
 if(n==="desk"){for(const i of [0,1,2,3]){const v=p.locator(".view").nth(i);await v.scrollIntoViewIfNeeded();await v.evaluate(e=>e.scrollLeft=9999);await p.waitForTimeout(500);await set(i===0?3000:6500);await v.screenshot({path:`shots/desk-row${i}.jpg`,type:"jpeg",quality:82})}}
 if(n==="calm"){await p.locator(".closer").first().screenshot({path:"shots/calm.jpg",type:"jpeg",quality:78})}
 if(n==="iphone"||n==="phone"){const c=p.locator(".closer").first().locator(".stage"),T=[400,800,1400,2000,2600,3200,4200,6500],r=[];for(const t of T){await set(t);r.push((await c.screenshot({type:"jpeg",quality:80})).toString("base64"))}
  await p.fill("#v6","500%");await set(2600);r.push((await c.screenshot({type:"jpeg",quality:80})).toString("base64"));await p.locator("[data-am]").first().click();await p.waitForTimeout(100);await set(6500);r.push((await c.screenshot({type:"jpeg",quality:80})).toString("base64"));
  const q=await b.newPage({viewport:{width:1500,height:300}});await q.setContent(`<body style="margin:6px;font:13px sans-serif"><div style="display:flex;flex-wrap:wrap;gap:5px">${r.map((x,j)=>`<div>${T[j]||"changed"}<br><img src="data:image/jpeg;base64,${x}" width="290"></div>`).join("")}</div>`);await q.waitForTimeout(300);await q.screenshot({path:`shots/${n}-acca.jpg`,type:"jpeg",quality:84,fullPage:true});await q.close();
  const v=p.locator(".view").first();await v.scrollIntoViewIfNeeded();await v.evaluate(e=>e.scrollLeft=9999);await p.waitForTimeout(600);await set(3000);await v.screenshot({path:`shots/${n}-row.jpg`,type:"jpeg",quality:84})}
 if(n==="phone"){await p.reload();await p.waitForTimeout(800);const c=await p.context().newCDPSession(p);await c.send("Emulation.setCPUThrottlingRate",{rate:6});await p.waitForTimeout(400);console.log("frames a second, 6x slower",JSON.stringify(await p.evaluate(()=>new Promise(r=>{let n=0,a=performance.now(),l=a,m=0;const f=t=>{n++;m=Math.max(m,t-l);l=t;t-a<3000?requestAnimationFrame(f):r([Math.round(n/(t-a)*1000),Math.round(m)])};requestAnimationFrame(f)}))))}
 await b.close()};
await Promise.all([["desk",chromium,1200,1.5,{}],["phone",chromium,390,3,{}],["iphone",webkit,390,3,{}],["calm",chromium,390,1,{reducedMotion:"reduce"}]].map(one));srv.close();
console.log("errors",errs);for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
