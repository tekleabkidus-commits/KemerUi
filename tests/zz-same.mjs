// What is already published looks the same with the new build: main in ../old, this build here.
import fs from "node:fs"; import { chromium } from "playwright";
const read = (p) => JSON.parse(fs.readFileSync(p)); const b = await chromium.launch(); fs.mkdirSync("shots", { recursive: true });
const ex = read("contracts/examples/modules/M04_promotion_collection.json"); const presets = read("contracts/promotion_presets.json").presets.slice(0, 13);
const t = (en) => ({ en }); const items = presets.map((p, i) => ({ ...ex.content.items[0], id: p.id, title: t(p.title), summary: p.support ? t(p.support) : undefined, badge: t(p.value), artwork_preset: i === 12 ? undefined : p.id, highlight_value: t(p.value), highlight_unit: t(p.unit) }));
const cases = [];
for (const d of ["standard", "obsidian", "pocket", "neon", "cutout", ...read("contracts/design_options.json").groups.find((g) => g.type_key === "promotion_collection").designs.map((x) => x.key)].filter((d, i, a) => a.indexOf(d) === i && !["sunburst", "blocks", "night"].includes(d)))
  for (const variant of ["cards_carousel", "cards_grid"]) for (const size of [undefined, { all: 74 }]) cases.push([`promo ${d} ${variant} ${size ? 74 : ""}`, { ...ex, id: "p", variant, style: size ? { size } : {}, content: { ...ex.content, heading: t("Promotions"), items, design_preset: d, animation_style: "none", autoplay: false } }]);
for (const f of fs.readdirSync("contracts/examples/modules")) cases.push([f, { ...read("contracts/examples/modules/" + f), id: "m" }]);
const html = (base, node) => { const m = read(base + "public/build/manifest.json"), e = m["resources/js/public.tsx"]; const s = { public_id: "c", release: "r", origins: [], settings: { theme: { colors: { background: "#f1f1f1", text: "#17243c" } } }, document: { default_locale: "en", locales: ["en"], nodes: [node] } };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` + [e, ...e.imports.map((i) => m[i])].flatMap((v) => v.css || []).map((f) => `<link rel="stylesheet" href="/build/${f}">`).join("") + `</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify(s).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${e.file}"></script></body></html>`; };
const shoot = async (base, node, w) => { const c = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" }); const p = await c.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message));
  await p.clock.install({ time: new Date("2027-01-01T12:00:00Z") }); await p.clock.pauseAt(new Date("2027-01-01T12:00:05Z")).catch(() => {});
  await c.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: html(base, node) }); const f = base + "public" + u.pathname; if (/^\/(build|design-presets)/.test(u.pathname) && fs.existsSync(f)) return r.fulfill({ path: f }); return r.fulfill({ status: 404 }); });
  await p.goto("https://same.invalid/"); await p.locator("#root > *").first().waitFor({ state: "attached" }); await p.clock.runFor(1500); await p.waitForLoadState("networkidle"); await p.waitForTimeout(250);
  const text = await p.evaluate(() => document.getElementById("root").innerText); const s = await p.screenshot({ fullPage: true, animations: "disabled" }); await c.close(); return [s, text, err]; };
let bad = 0, n = 0; const todo = cases.flatMap(([name, node]) => [390, 1280].map((w) => [name, node, w]));
const same = (a, z) => a[0].equals(z[0]) && a[1] === z[1] && String(a[2]) === String(z[2]);
const work = async () => { for (let job; (job = todo.shift()); ) { const [name, node, w] = job; n++; const olds = [], news = []; let ok = false;
  for (let k = 0; k < 4 && !ok; k++) { olds.push(await shoot("old/", node, w)); news.push(await shoot("", node, w)); ok = olds.some((a) => news.some((z) => same(a, z))); }
  if (!ok) { bad++; const noisy = !same(olds[0], olds[1]); console.log("DIFFERENT", name, w, noisy ? "(old differs from itself)" : "", olds[0][1] === news[0][1], olds[0][2], news[0][2]); if (bad < 5) { fs.writeFileSync(`shots/d${bad}-old.jpg`, olds[0][0]); fs.writeFileSync(`shots/d${bad}-new.jpg`, news[0][0]); } } } };
await Promise.all([1, 2, 3, 4].map(work));
console.log(`SAME: ${n - bad} of ${n}`); await b.close(); if (bad) process.exit(1);
