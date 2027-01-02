import { chromium } from "playwright"; import fs from "node:fs";
fs.mkdirSync("shots", { recursive: true });
const browser = await chromium.launch(); const errors = [];
const times = (process.env.TIMES || "0,15,20,24.6,26,28,31,34,37,38.5,41,44,46,50,53,56,61").split(",").map(Number);
const strip = async (id, what, where, w, scale = 1, calm = false, list = times) => {
  const page = await browser.newPage({ viewport: { width: w < 500 ? 420 : 1230, height: 900 }, deviceScaleFactor: 1, reducedMotion: calm ? "reduce" : "no-preference" });
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("file://" + process.cwd() + "/demo.html"); await page.evaluate(() => document.fonts.ready);
  await page.click(`[data-set="what:${what}"]`); await page.click(`[data-set="where:${where}"]`);
  await page.evaluate(([id, w, what]) => { const box = document.querySelector(`.box[data-id="${id}"]`); const el = box.shadowRoot.firstElementChild; el.style.zoom = 1; el.style.width = w + "px"; document.body.style.width = "2000px"; box.style.maxWidth = "none"; box.style.width = w + "px"; box.style.height = el.offsetHeight + "px"; document.querySelectorAll(".box").forEach((b) => b !== box && b.closest("section").remove()); document.querySelectorAll("nav,.top,h2,h2+p").forEach((n) => n.remove()); el.removeAttribute("data-rest"); }, [id, w, what]);
  await page.waitForTimeout(150);
  const box = page.locator(`.box[data-id="${id}"]`);
  const all = [];
  for (const t of list) {
    await page.evaluate(([id, t]) => { const r = document.querySelector(`.box[data-id="${id}"]`).shadowRoot; r.firstElementChild.removeAttribute("data-rest"); for (const a of r.getAnimations({ subtree: true }).concat(document.getAnimations())) { a.pause(); a.currentTime = t * 90; } }, [id, t]);
    all.push((await box.screenshot({ type: "png" })).toString("base64"));
  }
  await page.close(); return all;
};
const sheet = async (name, pics, cols, zoom, labels) => {
  const page = await browser.newPage({ viewport: { width: 100, height: 100 } });
  await page.setContent(`<body style="margin:0;background:#888"><div style="display:grid;grid-template-columns:repeat(${cols},max-content);gap:6px;width:max-content">${pics.map((p, i) => `<figure style="margin:0;font:12px sans-serif"><img style="zoom:${zoom};display:block" src="data:image/png;base64,${p}">${labels[i]}</figure>`).join("")}</div>`);
  await page.locator("div").screenshot({ path: `shots/${name}.jpg`, type: "jpeg", quality: 78 }); await page.close();
};
const jobs = JSON.parse(fs.readFileSync("jobs.json"));
for (const j of jobs) { const t = j.times || times; const pics = []; const labels = []; for (const id of j.ids) { pics.push(...(await strip(id, j.what, j.where, j.w, 1, j.calm, t))); labels.push(...t.map((x) => id + " " + x + "%")); } await sheet(j.name, pics, j.cols, j.zoom || 1, labels); }
console.log("errors", JSON.stringify([...new Set(errors)]));
await browser.close();
for (const f of fs.readdirSync("shots")) console.log("FILE " + f + "\n" + fs.readFileSync("shots/" + f).toString("base64").match(/.{1,20000}/g).join("\n") + "\nEND");
