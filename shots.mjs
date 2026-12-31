import { chromium } from "playwright";
const url = "file://" + process.cwd() + "/tests/demo.html"; const errors = []; const rows = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url); const cdp = await page.context().newCDPSession(page); await cdp.send("Performance.enable");
const one = async (group, id, name) => {
  await page.click(`[data-set="group:${group}"]`);
  for (const what of ["widget", "popup"]) {
    await page.click(`[data-set="what:${what}"]`); await page.evaluate((id) => document.querySelector("#a-" + id).scrollIntoView(), id);
    await page.selectOption("#a-" + id, name);
    await page.evaluate((id) => { for (const s of document.querySelectorAll("main section")) if (!s.querySelector("#a-" + id)) s.remove(); }, id); 
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 }); await page.waitForTimeout(500);
    const get = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    const a = await get();
    const f = await page.evaluate(() => new Promise((done) => { let n = 0, worst = 0, last = performance.now(); const start = last; const step = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - start < 2500) requestAnimationFrame(step); else done([Math.round(n / ((t - start) / 1000)), Math.round(worst)]); }; requestAnimationFrame(step); }));
    const b = await get(); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    rows.push({ id, name, what, fps: f[0], worst: f[1], "main %": Math.round(((b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp)) * 100) });
  }
};
await one("other", "cash", "none"); await one("other", "cash", "money"); await one("football", "match", "none"); await one("football", "match", "lights");
await one("football", "ucl-final", "confetti"); await one("football", "arsenal-sad", "rain"); await one("holiday", "newyear", "fireworks");
console.table(rows); console.log("errors", errors); await browser.close();
