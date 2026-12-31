import { chromium } from "playwright";
import fs from "node:fs";
const out = "shots"; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(); const errors = [];
const page = await browser.newPage({ viewport: { width: 1230, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("file://" + process.cwd() + "/tests/demo.html");
await page.click('[data-set="group:other"]');
for (const [what, where] of [["widget", "phone"], ["widget", "desk"], ["popup", "phone"]]) {
  await page.click(`[data-set="what:${what}"]`); await page.click(`[data-set="where:${where}"]`);
  await page.locator("select").nth(0).selectOption("money");
  await page.setViewportSize({ width: 1230, height: Math.min(9000, await page.evaluate(() => document.documentElement.scrollHeight)) });
  for (const t of [1, 2]) { await page.waitForTimeout(1300); await page.screenshot({ path: `${out}/${what}-${where}-${t}.jpg`, type: "jpeg", quality: 82 }); }
}
console.log("errors", [...new Set(errors)]);
await browser.close();
for (const f of fs.readdirSync(out)) console.log("FILE " + f + "\n" + fs.readFileSync(out + "/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
