import { chromium } from "playwright";
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const p = await c.newPage(); const all = new Map();
p.on("response", async (r) => { const u = r.url(); if (!/laravel\.cloud/.test(u)) return; const h = r.headers();
  const s = await r.request().sizes().catch(() => ({})); all.set(u, [s.responseBodySize, r.request().resourceType(), h["cache-control"], h["cf-cache-status"], h["content-encoding"], h["content-type"], h["x-cache"]]); });
await p.goto("https://kemer.co/en/pages/4378/1", { waitUntil: "load", timeout: 60000 }).catch((e) => console.log("go", e.message));
await p.waitForTimeout(15000);
const show = (t) => { console.log("== " + t); let sum = {}; for (const [u, x] of all) { console.log("REQ", u.replace(/https:\/\/[^/]+/, "").slice(0, 110), ...x); sum[x[1]] = (sum[x[1]] || 0) + (x[0] || 0); } console.log("SUM", JSON.stringify(sum)); };
show("first");
for (let y = 0; y < 8; y++) { await p.mouse.wheel(0, 500); await p.evaluate(() => scrollBy(0, 500)); await p.waitForTimeout(700); }
for (const f of p.frames()) { const n = await f.evaluate(async () => { const v = [...document.querySelectorAll(".kd-viewport")]; for (const e of v) for (let x = 0; x < e.scrollWidth; x += 200) { e.scrollLeft = x; await new Promise((r) => setTimeout(r, 150)); } return v.length; }).catch(() => 0); if (n) console.log("ROWS", n, f.url().replace(/https:\/\/[^/]+/, "")); }
await p.waitForTimeout(3000); show("all");
await p.screenshot({ path: "shots/live.jpg", type: "jpeg", quality: 70, fullPage: true });
await b.close();
