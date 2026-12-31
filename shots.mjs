import { chromium } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out, { recursive: true });
const url = "file://" + process.cwd() + "/tests/demo.html";
const browser = await chromium.launch();
const errors = [];
const jobs = [];
const only = new RegExp(process.env.ONLY || ".");
for (const [name, width, height, scale] of [["desk", 1230, 900, 1], ["phone", 390, 844, 1]])
  for (const motion of ["no-preference", ...(name === "phone" ? ["reduce"] : [])])
    for (const group of ["holiday", "football", "other", "personal"])
      jobs.push(async () => {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: motion });
        page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        await page.goto(url);
        await page.click(`[data-set="group:${group}"]`);
        for (const what of ["widget", "popup"]) for (const where of name === "phone" ? ["phone"] : ["phone", "desk"]) {
          if (motion === "reduce" && what === "popup") continue;
          const label = `${name}-${motion === "reduce" ? "calm-" : ""}${group}-${what}-${where}`; if (!only.test(label)) continue;
          await page.click(`[data-set="what:${what}"]`); await page.click(`[data-set="where:${where}"]`);
          const h = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ width, height: name === "phone" ? 1500 : Math.min(h, 9000) });
          await page.waitForTimeout(1600);
          for (const t of motion === "reduce" || where === "desk" || name === "phone" ? [1] : [1, 2]) { await page.screenshot({ path: `${out}/${name}-${motion === "reduce" ? "calm-" : ""}${group}-${what}-${where}-${t}.jpg`, type: "jpeg", quality: 68 }); await page.waitForTimeout(900); }
          await page.setViewportSize({ width, height });
        }
        await page.close();
      });
let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < jobs.length) await jobs[i++](); }));
console.log("errors", [...new Set(errors)]);
await browser.close();
for (const f of fs.readdirSync(out)) console.log("FILE " + f + "\n" + fs.readFileSync(out + "/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
