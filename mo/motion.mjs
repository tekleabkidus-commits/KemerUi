import http from "node:http"; import { createRequire } from "node:module"; import { kemer } from "./fake.mjs";
const SIM = process.env.SIM, P = +(process.env.PORT || 8800);
const k = await kemer(P); k.follow([["KEMERYEAR", Date.now() - 1000, Date.now() + 36e5]], "newyear");
const tall = (n) => `<div style="height:${n}px;background:linear-gradient(#eee,#ccc)">site</div>`;
const page = (b) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0">${b}</body></html>`;
const pages = {
  "/top": page(k.widget + tall(2500)),
  "/below": page(tall(1800) + k.widget + tall(1500)),
  "/nested": page(tall(1200) + `<iframe id=outer src="http://127.0.0.1:${P + 2}/inner" style="width:100%;height:900px;border:0"></iframe>` + tall(900)),
  "/late": page(tall(100) + `<div id=box style="display:none">${k.widget}</div>` + tall(1500) + "<script>setTimeout(()=>box.style.display='block',2500)</script>"),
  "/flat": page(tall(100) + `<div id=box style="height:0;overflow:hidden">${k.widget}</div>` + tall(1500) + "<script>setTimeout(()=>box.style.height='292px',2500)</script>"),
  "/carousel": page(`<div style="overflow:hidden;width:100%"><div id=box style="display:flex;width:200%;transform:translateX(-50%)"><div style="width:50%">${k.widget.replace("100vw", "100%")}</div><div style="width:50%">x</div></div></div>` + tall(1500) + "<script>setTimeout(()=>{box.style.transition='transform .4s';box.style.transform='none'},2500)</script>"),
  "/popup": page(`<button id=go onclick="this.textContent=1" style="width:200px;height:90px">button</button>` + tall(3000) + `<script>window.heard=[];for(const t of ["pointerdown","touchstart","touchmove","touchend","click","scroll"])document.addEventListener(t,e=>heard.length<40&&heard.push(t+(e.isTrusted?"+":"-")),true);addEventListener("error",e=>heard.push("ERR "+e.message))</scr`+`ipt>` + k.site), "/other": page("other"), "/inner": page(k.widget + tall(500)),
};
for (const port of [P + 1, P + 2]) http.createServer((q, r) => { const h = pages[q.url.split("?")[0]]; r.writeHead(h ? 200 : 404, { "content-type": "text/html" }); r.end(h || ""); }).listen(port);
const S = `http://localhost:${P + 1}`;
/** What the frame really does: paused or not, and how many places moving parts have taken in 1.5 seconds. */
const probe = `(async()=>{const root=document.getElementById('promo');if(!root)return{none:true};const pick=s=>[...document.querySelectorAll(s)];const seen={fx:new Set,gift:new Set};for(let i=0;i<10;i++){seen.fx.add(pick('.fx i').slice(0,12).map(e=>getComputedStyle(e).transform+getComputedStyle(e).opacity).join());seen.gift.add(pick('.gx .ray,.gx .hero,.gx .lid').map(e=>getComputedStyle(e).transform).join());await new Promise(d=>setTimeout(d,150))}const a=document.getAnimations();return{rest:root.hasAttribute('data-rest'),running:a.filter(x=>x.playState==='running').length,of:a.length,background:seen.fx.size,gift:seen.gift.size,less:matchMedia('(prefers-reduced-motion:reduce)').matches}})()`;
const good = (r) => r && !r.rest && r.background > 4 && r.gift > 4;
const rows = [];
const say = (who, what, r) => { rows.push(good(r)); console.log((good(r) ? "MOVES " : "STILL ") + who + " | " + what + " | " + JSON.stringify(r)); };
if (!SIM) {
  const { chromium, webkit, devices } = createRequire(process.env.MODS + "/")("playwright");
  const which = { android: [chromium, devices["Pixel 7"], process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ["--no-sandbox", "--headless=shell"] } : {}], iphone: [webkit, devices["iPhone 14"], {}] };
  for (const name of (process.env.ENGINES || "android,iphone").split(",")) {
    const [engine, device, options] = which[name]; const b = await engine.launch(options);
    for (const reports of ["real", "older first"]) {
      const c = await b.newContext(device); c.setDefaultTimeout(15000);
      if (reports !== "real") await c.addInitScript(() => { const R = window.IntersectionObserver; window.IntersectionObserver = class extends R { constructor(t, o) { super((e, s) => t([{ target: e[0].target, isIntersecting: !e[0].isIntersecting, intersectionRatio: 1 - e[0].intersectionRatio }, ...e], s), o); } }; });
      const look = async (p, what, kind = "/widget") => { const f = p.frames().find((f) => f.url().includes("/embed/promo/b" + kind)); say(name + ", " + reports, what, f ? await f.evaluate(probe) : null); };
      const go = async (path) => { const p = await c.newPage(); await p.goto(S + path); await p.waitForTimeout(1500); return p; };
      const to = (p, y) => p.evaluate((y) => scrollTo(0, y), y).then(() => p.waitForTimeout(700));
      const jobs = [
        async () => { const p = await go("/top"); await look(p, "top of the page"); await to(p, 2000); await to(p, 0); await look(p, "scrolled away and back"); for (let i = 0; i < 12; i++) await p.evaluate((y) => scrollTo(0, y), i % 2 ? 0 : 1500); await to(p, 0); await look(p, "fast up and down"); await p.goto(S + "/other"); await p.goBack(); await p.waitForTimeout(1500); await look(p, "another page and Back"); const q = await c.newPage(); await q.goto(S + "/other"); await q.waitForTimeout(1500); await p.bringToFront(); await p.waitForTimeout(700); await look(p, "another tab and back"); await p.setViewportSize({ width: 800, height: 380 }); await p.waitForTimeout(600); await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(600); await look(p, "phone turned and turned back"); },
        async () => { const p = await go("/below"); await to(p, 1600); await look(p, "low on the page"); },
        async () => { const p = await go("/below"); await to(p, 1215); await look(p, "only its top edge in view"); },
        async () => { const p = await go("/nested"); await to(p, 1100); await look(p, "frame in a frame"); await to(p, 0); await to(p, 1100); await look(p, "frame in a frame, away and back"); },
        async () => { const p = await go("/late"); await p.waitForTimeout(3000); await look(p, "hidden at first"); },
        async () => { const p = await go("/flat"); await p.waitForTimeout(3000); await look(p, "no height at first"); },
        async () => { const p = await go("/carousel"); await p.waitForTimeout(3000); await look(p, "slides in from the side"); },
        async () => { const p = await go("/popup"); await p.touchscreen.tap(100, 300); await p.waitForTimeout(3500); await look(p, "pop-up", "/popup"); const q = await c.newPage(); await q.goto(S + "/other"); await q.waitForTimeout(1000); await p.bringToFront(); await p.waitForTimeout(500); await look(p, "pop-up, another tab and back", "/popup"); },
      ];
      await Promise.all(jobs.map((j, i) => j().catch((e) => { rows.push(false); console.log("ERROR " + name + " " + i + " " + e.message.slice(0, 300)); })));
      await c.close();
    }
    await b.close();
  }
} else {
  // The iPhone simulator, driven by Apple's own safaridriver.
  const D = "http://localhost:" + SIM; let id;
  const w = async (m, path, body) => { const r = await fetch(D + path, { method: m, body: body && JSON.stringify(body), headers: { "content-type": "application/json" } }); const j = await r.json(); if (j.value?.error) throw Error(j.value.error + " " + j.value.message); return j.value; };
  const wait = (ms) => new Promise((d) => setTimeout(d, ms));
  const caps = { browserName: "safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": process.env.UDID };
  const s = await w("POST", "/session", { capabilities: { alwaysMatch: caps } }); id = "/session/" + s.sessionId; console.log("SAFARI", JSON.stringify(s.capabilities).slice(0, 500));
  const js = (script, args = []) => w("POST", id + "/execute/sync", { script, args });
  const ask = async () => w("POST", id + "/execute/async", { script: `const done=arguments[arguments.length-1];${probe}.then(done)`, args: [] });
  const into = async (css) => w("POST", id + "/frame", { id: await w("POST", id + "/element", { using: "css selector", value: css }) });
  const top = () => w("POST", id + "/frame", { id: null });
  await w("POST", id + "/timeouts", { script: 20000 });
  const shots = async (what) => { const a = new Set(); for (let i = 0; i < 4; i++) { a.add(await w("GET", id + "/screenshot")); await wait(350); } console.log("PICTURES that differ, " + what + ": " + a.size + " of 4"); };
  const look = async (what, frames = ["iframe"]) => { await top(); await shots(what); for (const f of frames) await into(f); say("iPhone simulator", what, await ask()); await top(); };
  const go = async (path) => { await w("POST", id + "/url", { url: S + path }); await wait(2500); };
  const to = async (y) => { await js("scrollTo(0,arguments[0])", [y]); await wait(900); };
  const at = async (css) => js("const r=document.querySelector(arguments[0]).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]", [css]);
  const finger = (steps) => w("POST", id + "/actions", { actions: [{ type: "pointer", id: "f", parameters: { pointerType: "touch" }, actions: steps }] });
  const opened = () => js("return [!!document.getElementById('kemerPromoOverlay'), scrollY]");
  const B = ["#kemerPromoOverlay iframe"];
  const tell = async (what) => { console.log("OPEN " + what + " " + JSON.stringify(await js("return {open:!!document.getElementById('kemerPromoOverlay'),seen:(document.getElementById('kemerPromoOverlay')||{style:{}}).style.opacity,y:scrollY,w:innerWidth,h:innerHeight,button:document.getElementById('go').textContent,heard:heard.join(' '),on:!!window.kemerPromoOn,rest:sessionStorage.getItem('kemerPromoRest'),vis:document.visibilityState}"))); console.log("STATE " + JSON.stringify(await w("POST", id + "/execute/async", { script: "const d=arguments[0];kemerPlayer.state().then(s=>d(s.popups),e=>d('no '+e))", args: [] }))); };
  for (const j of [
    async () => { await go("/popup"); await tell("before"); const go_ = await w("POST", id + "/element", { using: "css selector", value: "#go" }); await w("POST", id + "/element/" + Object.values(go_)[0] + "/click", {}); await wait(4000); await tell("after the driver's own tap on a button"); if ((await opened())[0]) await look("pop-up after a tap", B); },
    async () => { await go("/popup"); const [x, y] = await at("#go"); await finger([{ type: "pointerMove", duration: 0, x, y }, { type: "pointerDown", button: 0 }, { type: "pause", duration: 60 }, { type: "pointerUp", button: 0 }]); await wait(4000); await tell("after a finger on a button"); if ((await opened())[0]) await look("pop-up after a finger", B); },
    async () => { await go("/popup"); await finger([{ type: "pointerMove", duration: 0, x: 200, y: 500 }, { type: "pointerDown", button: 0 }, ...[460, 410, 350, 290, 230].map((y) => ({ type: "pointerMove", duration: 60, x: 200, y })), { type: "pointerUp", button: 0 }]); await wait(4000); await tell("after a swipe"); if ((await opened())[0]) await look("pop-up after a swipe", B); },
  ]) await j().catch((e) => { rows.push(false); console.log("ERROR " + e.message.slice(0, 400)); });
  await w("DELETE", id).catch(() => {});
}
console.log(`RESULT ${rows.filter(Boolean).length} of ${rows.length} move`); process.exit(0);
