import { chromium } from "playwright"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch();const errs=[];
const open=async(w,h,dsf=1)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:dsf});p.on("pageerror",e=>console.log("ERR",e.message));p.on("requestfailed",r=>console.log("FAILED",r.url().slice(0,90)));await p.goto("file://"+process.cwd()+"/site/index.html");await p.waitForTimeout(1500);return p};
const j=(p,n,o={})=>p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:80,...o});
let p=await open(1320,900,1.25);await j(p,"top");
for(let i=1;i<=6;i++){const a=p.locator("#d"+i);await a.scrollIntoViewIfNeeded();await p.waitForTimeout(i==3||i==5?1800:400);await a.screenshot({path:`shots/d${i}.jpg`,type:"jpeg",quality:82})}
console.log("WIDE",await p.evaluate(()=>document.documentElement.scrollWidth+" "+innerWidth));
console.log("HEIGHTS",await p.evaluate(()=>[...document.querySelectorAll("[data-d]")].map(e=>e.dataset.d+":"+e.firstElementChild.offsetHeight).join(" ")));
await p.evaluate(()=>scrollTo(0,0));
for(const s of ["loading","hidden"]){await p.click(`#state [data-v=${s}]`);await p.waitForTimeout(700);await j(p,"s-"+s)}
await p.close();
p=await open(390,844,1.5);await j(p,"phone");console.log("WIDE",await p.evaluate(()=>document.documentElement.scrollWidth+" "+innerWidth));await p.close();
p=await open(1320,900,1);await p.click("#lang [data-v=am]");await p.click("#tone [data-v=night]");await p.waitForTimeout(600);await p.locator("#six").screenshot({path:"shots/am-night.jpg",type:"jpeg",quality:72});
/* the reader's place is kept */
const rel=()=>p.evaluate(()=>{const a=document.querySelector("#phone"),q=a.querySelector(".promos");return [Math.round(q.getBoundingClientRect().top-a.getBoundingClientRect().top),a.scrollTop,a.scrollHeight]});
await p.addStyleTag({content:"#phone .promos{padding-bottom:1200px!important}"});await p.evaluate(()=>{document.querySelector("#phone").scrollTop=760});const r0=await rel();
for(const s of ["hidden","normal","loading","hidden","back"]){await p.click(`#state [data-v=${s}]`);await p.waitForTimeout(700);console.log("MOVED",s,JSON.stringify(r0),JSON.stringify(await rel()))}
/* a screen that stands still for the strip and the slips, one by one in the page */
await p.evaluate(()=>{document.querySelector("#phone").scrollTop=0;scrollTo(0,0)});await p.click("#lang [data-v=en]");await p.click("#tone [data-v='']");
for(const d of ["slips","spot"]){await p.click(`#pick [data-v=${d}]`);await p.waitForTimeout(1900);await j(p,"in-"+d)}
await b.close();
for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
