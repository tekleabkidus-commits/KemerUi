import { chromium } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out, { recursive: true });
const url = "file://" + process.cwd() + "/tests/demo.html";
const browser = await chromium.launch();
const errors = [];
const jobs = [];
for (const [name, width, height, scale] of [["desk", 1230, 900, 1], ["phone", 390, 844, 2]])
  for (const motion of ["no-preference", ...(name === "phone" ? ["reduce"] : [])])
    for (const group of ["holiday", "football", "other", "personal"])
      jobs.push(async () => {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: motion });
        page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        await page.goto(url);
        await page.click(`[data-set="group:${group}"]`);
        for (const what of ["widget", "popup"]) for (const where of name === "phone" ? ["phone"] : ["phone", "desk"]) {
          if (motion === "reduce" && what === "popup") continue;
          await page.click(`[data-set="what:${what}"]`); await page.click(`[data-set="where:${where}"]`);
          const h = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ width, height: Math.min(h, 9000) });
          await page.waitForTimeout(1600);
          for (const t of motion === "reduce" || where === "desk" || name === "phone" ? [1] : [1, 2]) { await page.screenshot({ path: `${out}/${name}-${motion === "reduce" ? "calm-" : ""}${group}-${what}-${where}-${t}.jpg`, type: "jpeg", quality: 80 }); await page.waitForTimeout(900); }
          await page.setViewportSize({ width, height });
        }
        await page.close();
      });
let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < jobs.length) await jobs[i++](); }));
// How much work each animation is for a slow phone.
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await page.goto(url); const cdp = await page.context().newCDPSession(page); await cdp.send("Performance.enable");
const rows = [];
for (const what of ["widget", "popup"]) {
  await page.click(`[data-set="what:${what}"]`);
  const names = await page.$$eval("#a-newyear option", (all) => all.map((o) => o.value));
  await page.evaluate(() => document.querySelector("#a-newyear").scrollIntoView());
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  for (const name of names) {
    await page.selectOption("#a-newyear", name); await page.waitForTimeout(500);
    const get = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    const a = await get();
    const frames = await page.evaluate(() => new Promise((done) => { let n = 0, worst = 0, last = performance.now(); const start = last; const step = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - start < 1500) requestAnimationFrame(step); else done([Math.round(n / ((t - start) / 1000)), Math.round(worst)]); }; requestAnimationFrame(step); }));
    const b = await get();
    rows.push({ what, name, fps: frames[0], "longest ms": frames[1], "main thread %": Math.round(((b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp)) * 100), layouts: b.LayoutCount - a.LayoutCount });
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
}
console.table(rows); console.log("errors", [...new Set(errors)]);
await browser.close();
