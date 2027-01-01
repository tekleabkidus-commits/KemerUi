// Draws the public games row in WebKit and Chromium for each motion.
import fs from "node:fs"; import { chromium, webkit, devices } from "playwright";
const read=(p)=>JSON.parse(fs.readFileSync(p)); const manifest=read("public/build/manifest.json"); const entry=manifest["resources/js/public.tsx"];
const ex=read("contracts/examples/modules/M03_icon_navigation.json"); const icons=Object.entries(read("contracts/bundled_icons.json")).filter(([k])=>k.startsWith("game_")).slice(1,5);
const css=[entry,...entry.imports.map(i=>manifest[i])].flatMap(v=>v.css||[]).map(f=>`<link rel="stylesheet" href="/build/${f}">`).join("");
let doc; const html=()=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">'+css+`</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify({public_id:"row",release:"r",origins:[],settings:{theme:{colors:{}}},document:{default_locale:"en",locales:["en"],...doc}}).replaceAll("<","\\u003c")}</script><script type="module" src="/build/${entry.file}"></script></body></html>`;
fs.mkdirSync("/tmp/m",{recursive:true});
for (const [name,engine] of [["webkit",webkit],["chromium",chromium]]) { const b=await engine.launch();
 for (const reduced of ["no-preference","reduce"]) { const c=await b.newContext({...(name==="webkit"?devices["iPhone 14"]:{viewport:{width:390,height:700}}),reducedMotion:reduced});
  const p=await c.newPage(); await p.route("**/*",r=>{const u=new URL(r.request().url()); if(u.pathname==="/x")return r.fulfill({contentType:"text/html",body:html()}); if(fs.existsSync("public"+u.pathname))return r.fulfill({path:"public"+u.pathname}); return r.abort();});
  for (const motion of ["none","swing","pulse","float","flip","sweep"]) for (const shape of ["full_image"]) { doc={...ex,variant:"rail",actions:[],content:{...ex.content,design_preset:"gentle_swing",animation_style:motion,image_treatment:shape,items:icons.map(([k,i])=>({id:k,label:{en:i.name},icon:{source:"bundled",key:k},action:"choose_destination"}))}};
   await p.goto("https://x.invalid/x"); await p.waitForTimeout(900); await p.screenshot({path:`/tmp/m/${name}-${reduced==="reduce"?"calm":"moving"}-${motion}.jpg`,type:"jpeg",quality:80,clip:{x:0,y:0,width:390,height:150}}); } } await b.close(); }
