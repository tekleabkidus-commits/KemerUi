import { chromium, webkit, devices } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out); const errors = [], dir = "file://" + process.cwd() + "/";
const watch = (p) => { p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text())); };
const at = (page, t) => page.evaluate((t) => { for (const b of document.querySelectorAll("[data-id]")) for (const a of b.shadowRoot.getAnimations({ subtree: true })) { const gx = a.effect.target.closest(".gx"); a.pause(); a.currentTime = gx ? t : 2600; } }, t);
const b = await chromium.launch();
const open = async (o, f = "demo.html") => { const p = await b.newPage(o); watch(p); await p.goto(dir + f); await p.waitForTimeout(1500); return p; };
const jobs = [
  async () => { const p = await open({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 }); await at(p, 1400); await p.screenshot({ path: out + "/desk.jpg", fullPage: true, type: "jpeg", quality: 82 });
    for (const [id, n] of [["genna", "g"], ["newyear", "n"]]) for (const what of ["widget", "popup"]) for (const t of [0, 760, 1000, 1400, 2200, 3050]) { await at(p, t); await p.locator(`.pair [data-id=${id}][data-what=${what}]`).screenshot({ path: `${out}/${n}-${what}-${String(t).padStart(4, "0")}.png` }); }
    for (const i of [0, 1]) { const el = p.locator(".wide").nth(i); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await at(p, 1400); await el.screenshot({ path: `${out}/wide${i}.png` }); } },
  async () => { const p = await open({ viewport: { width: 1200, height: 2300 }, deviceScaleFactor: 1 }, "big.html"); await at(p, 1400); await p.screenshot({ path: out + "/big.jpg", fullPage: true, type: "jpeg", quality: 82 }); },
  async () => { const p = await open({ viewport: { width: 320, height: 700 }, deviceScaleFactor: 1.5 }); await at(p, 1400); await p.screenshot({ path: out + "/small.jpg", fullPage: true, type: "jpeg", quality: 82 }); },
  async () => { const p = await open({ viewport: { width: 390, height: 700 }, reducedMotion: "reduce", deviceScaleFactor: 1.5 }); await p.screenshot({ path: out + "/calm.jpg", fullPage: true, type: "jpeg", quality: 82 }); },
  async () => { const p = await open({ viewport: { width: 1000, height: 700 } }); for (const w of [780, 920]) { await p.evaluate((w) => { for (const e of document.querySelectorAll(".wide")) e.style.width = w + "px"; }, w); await at(p, 1400); await p.locator(".wide").first().screenshot({ path: `${out}/wide${w}.png` }); } },
  ...[["iphone", webkit, "iPhone 14"], ["android", chromium, "Pixel 7"]].map(([name, kind, dev]) => async () => { const br = await kind.launch(); const c = await br.newContext({ ...devices[dev] }); const q = await c.newPage(); watch(q); await q.goto(dir + "demo.html"); await q.waitForTimeout(3000);
    console.log(name, await q.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
    const one = q.locator(".gx").first(); const s = new Set(); for (let i = 0; i < 6; i++) { s.add((await one.screenshot()).toString("base64")); await q.waitForTimeout(400); } console.log(name, "different pictures of 6:", s.size);
    await q.screenshot({ path: `${out}/${name}.jpg`, fullPage: true, type: "jpeg", quality: 80, scale: "css" }); await br.close(); }),
];
await Promise.all(jobs.map((j) => j()));
{ const c = await b.newContext({ ...devices["Pixel 7"] }); const q = await c.newPage(); await q.goto(dir + "demo.html"); await q.waitForTimeout(1000); const cdp = await c.newCDPSession(q); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 }); console.log("fps slow phone", await q.evaluate(() => new Promise((d) => { let n = 0; const s = performance.now(); const f = (t) => { n++; t - s < 4000 ? requestAnimationFrame(f) : d(Math.round(n / (t - s) * 1000)); }; requestAnimationFrame(f); }))); }
await b.close(); console.log("errors", [...new Set(errors)]);
for (const f of fs.readdirSync(out)) console.log("FILE " + f + "\n" + fs.readFileSync(out + "/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
