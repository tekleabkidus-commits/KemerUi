import { chromium, webkit, devices } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out); const errors = [];
const url = "file://" + process.cwd() + "/demo.html";
const watch = (p) => { p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text())); };
const at = (page, t) => page.evaluate((t) => { for (const b of document.querySelectorAll("[data-id]")) for (const a of b.shadowRoot.getAnimations({ subtree: true })) if (a.effect.target.closest(".bn")) { a.pause(); a.currentTime = t; } }, t);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 }); watch(p); await p.goto(url); await p.waitForTimeout(2500);
await at(p, 1300); await p.screenshot({ path: out + "/desk.jpg", fullPage: true, type: "jpeg", quality: 85 });
for (const [id, name] of [["genna", "g"], ["newyear", "n"]]) for (const what of ["widget", "popup"]) { const el = p.locator(`.pair [data-id=${id}][data-what=${what}]`); await at(p, 1300); await el.screenshot({ path: `${out}/${name}-${what}.png` }); }
for (const t of [0, 1000, 2950, 3200]) { await at(p, t); await p.locator(".pair [data-id=genna][data-what=widget]").screenshot({ path: `${out}/t${t}.jpg`, type: "jpeg", quality: 85 }); }
for (const [name, kind, dev] of [["iphone", webkit, "iPhone 14"], ["android", chromium, "Pixel 7"]]) { const br = await kind.launch(); const c = await br.newContext({ ...devices[dev] }); const q = await c.newPage(); watch(q); await q.goto(url); await q.waitForTimeout(4000);
  const w = await q.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); console.log(name, w);
  if (name === "android") { const cdp = await c.newCDPSession(q); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 }); console.log("fps slow phone", await q.evaluate(() => new Promise((d) => { let n = 0; const s = performance.now(); const f = (t) => { n++; t - s < 3000 ? requestAnimationFrame(f) : d(Math.round(n / (t - s) * 1000)); }; requestAnimationFrame(f); }))); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); }
  const one = q.locator(".bn").first(); const s = new Set(); for (let i = 0; i < 6; i++) { s.add((await one.screenshot()).toString("base64")); await q.waitForTimeout(500); } console.log(name, "different pictures of 6:", s.size);
  await q.screenshot({ path: `${out}/${name}.jpg`, fullPage: true, type: "jpeg", quality: 80, scale: "css" }); await br.close(); }
const small = await b.newPage({ viewport: { width: 320, height: 700 }, deviceScaleFactor: 2 }); await small.goto(url); await small.waitForTimeout(2000); await small.screenshot({ path: out + "/small.jpg", fullPage: true, type: "jpeg", quality: 80 });
await b.close(); console.log("errors", [...new Set(errors)]);
for (const f of fs.readdirSync(out)) console.log("FILE " + f + "\n" + fs.readFileSync(out + "/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
