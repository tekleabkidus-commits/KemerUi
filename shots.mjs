import { chromium } from "playwright"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch();const open=async(w,h,k)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:k});p.on("pageerror",e=>console.log("ERR",e.message));p.on("requestfailed",r=>console.log("FAILED",r.url().slice(0,90)));await p.goto("file://"+process.cwd()+"/site/index.html");await p.waitForTimeout(1300);return p};
const j=(p,n,o={})=>p.screenshot({path:`shots/${n}.jpg`,type:"jpeg",quality:82,...o});
let p=await open(1320,900,1.25);await j(p,"top");for(const i of [1,2])await p.locator("#d"+i).screenshot({path:`shots/d${i}.jpg`,type:"jpeg",quality:84});
console.log("WIDE",await p.evaluate(()=>document.documentElement.scrollWidth+" "+innerWidth));console.log("HEIGHTS",await p.evaluate(()=>[...document.querySelectorAll("[data-d]")].map(e=>e.dataset.d+":"+e.firstElementChild.offsetHeight).join(" ")));
const h=()=>p.evaluate(()=>[...document.querySelectorAll(".slot")].map(s=>s.offsetHeight).join(" "));
await p.evaluate(()=>scrollTo(0,0));for(const s of ["half","hidden","back","half","loading","normal"]){await p.click(`#state [data-v=${s}]`);await p.waitForTimeout(700);console.log("INFO",s,await h());if(s=="half")await j(p,"s-half")}
await p.click("#lang [data-v=am]");await p.click("#tone [data-v=night]");await p.waitForTimeout(500);for(const i of [1,2])await p.locator("#d"+i).screenshot({path:`shots/n${i}.jpg`,type:"jpeg",quality:80});await p.close();
p=await open(390,844,1.5);await j(p,"phone");console.log("WIDE",await p.evaluate(()=>document.documentElement.scrollWidth+" "+innerWidth));
await b.close();for(const f of fs.readdirSync("shots"))console.log("FILE "+f+"\n"+fs.readFileSync("shots/"+f).toString("base64").match(/.{1,20000}/g).join("\n")+"\nEND");
