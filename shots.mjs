import { chromium } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(); const errors = [];
const page = await browser.newPage({ viewport: { width: 1230, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("file://" + process.cwd() + "/tests/demo.html");
await page.click('[data-set="group:football"]');
for (const [what, where, times] of [["widget", "phone", [0, 2400, 2900, 3250, 3700, 4600, 7300]], ["widget", "desk", [2900, 3700]], ["popup", "phone", [2900, 3700]]]) {
  await page.click(`[data-set="what:${what}"]`); await page.click(`[data-set="where:${where}"]`);
  await page.setViewportSize({ width: 1230, height: Math.min(9000, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await page.waitForTimeout(900);
  for (const t of times) {
    await page.evaluate((t) => { for (const box of document.querySelectorAll(".box")) for (const a of box.shadowRoot.getAnimations({ subtree: true })) if (a.effect.target.closest(".act")) { a.pause(); a.currentTime = t; } }, t);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${what}-${where}-${String(t).padStart(4, "0")}.jpg`, type: "jpeg", quality: 80 });
  }
}
console.log("errors", [...new Set(errors)]);
await browser.close();
for (const f of fs.readdirSync(out)) console.log("FILE " + f + "\n" + fs.readFileSync(out + "/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
