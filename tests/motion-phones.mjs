// Animations on phones: sections inside another website, by script and as a
// plain frame, in the engines of Android and of the iPhone, with a finger and
// with "less motion" switched on in the phone. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium, devices, webkit } from "playwright";

const probe = process.argv.includes("--probe");
const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const catalog = read("contracts/module_catalogue.json").modules;
const site = "https://site.invalid",
    cms = "https://cms.invalid";
const section = (number, content, change = {}) => {
    const m = catalog[number - 1];
    const n = read(`contracts/examples/modules/${m.id}_${m.type_key}.json`);
    return { ...n, ...change, content: { ...n.content, ...content } };
};
const games = section(
    3,
    { animation_style: "swing", design_preset: "gentle_swing", autoplay: true, interval_ms: 2500 },
    { variant: "rail" },
);
games.content.items = Array.from({ length: 12 }, (_, i) => ({
    ...structuredClone(games.content.items[0]),
    id: "game_" + i,
    label: { en: "Game " + i },
}));
const nodes = [
    games,
    section(4, { animation_style: "tilt", design_preset: "neon" }, { variant: "cards_carousel" }),
    section(7, { animation_style: "lift", design_preset: "wallet_levitation" }, { variant: "compact_strip" }),
    section(9, { animation_style: "float" }),
];
const snapshot = {
    public_id: "page",
    release: "release_1",
    origins: [site],
    settings: {},
    document: { default_locale: "en", locales: ["en"], settings: {}, nodes },
};
const css = [entry, ...entry.imports.map((i) => manifest[i])]
    .flatMap((v) => v.css || [])
    .map((file) => `<link rel="stylesheet" href="/build/${file}">`)
    .join("");
const inside = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${entry.file}"></script></body></html>`;
const ways = {
    script: `<script async src="${cms}/embed/v1/loader.js?page=page"></script>`,
    frame: `<iframe title="page" src="${cms}/embed/pages/page" style="width:100%;height:2400px;border:0"></iframe>`,
};
const host = (way) =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><h1>Website</h1>${ways[way]}<div style="height:1500px"></div></body></html>`;

/** Which sections really move: the place of the moving part, read several times. */
const moving = async (frame) =>
    frame.locator("#root").evaluate(async () => {
        const parts = {
            swing: ".icon_navigation .kd-nav-flipper",
            tilt: ".promotion_collection .kd-promo-art",
            lift: ".payment_actions :is(.pa-wallet, .kd-art-front)",
            float: ".faq > *",
        };
        const seen = Object.fromEntries(Object.keys(parts).map((name) => [name, new Set()]));
        let rail = new Set();
        for (let i = 0; i < 8; i++) {
            for (const [name, selector] of Object.entries(parts)) {
                const el = document.querySelector(selector);
                seen[name].add(el ? getComputedStyle(el).transform : "missing");
            }
            rail.add(document.querySelector(".icon_navigation .kd-viewport")?.scrollLeft);
            await new Promise((done) => setTimeout(done, 170));
        }
        return {
            ...Object.fromEntries(
                Object.entries(seen).map(([name, values]) => [
                    name,
                    values.has("missing") ? "missing" : values.size > 2,
                ]),
            ),
            autoslide: rail.size > 1,
        };
    });
const swipe = async (page, box) => {
    const client = await page.context().newCDPSession(page);
    const y = box.y + box.height / 2;
    const touch = (type, x) =>
        client.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
    await touch("touchStart", 300);
    for (let x = 290; x >= 120; x -= 17) await touch("touchMove", x);
    await touch("touchEnd");
};

const rows = [];
for (const [name, engine, device, options] of [
    ["android", chromium, devices["Pixel 7"], { executablePath: process.env.CHROMIUM }],
    ["iphone", webkit, devices["iPhone 14"], {}],
]) {
    const browser = await engine.launch(options);
    for (const way of Object.keys(ways))
        for (const motion of ["no-preference", "reduce"]) {
            const context = await browser.newContext({ ...device, reducedMotion: motion });
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            const errors = [];
            page.on("pageerror", (e) => errors.push(e.message));
            await page.route("**/*", (route) => {
                const url = new URL(route.request().url());
                if (url.origin === site)
                    return route.fulfill({ contentType: "text/html", body: host(way) });
                if (url.pathname === "/embed/pages/page")
                    return route.fulfill({ contentType: "text/html", body: inside });
                if (/^\/(build|design-presets|embed)\//.test(url.pathname) && fs.existsSync("public" + url.pathname))
                    return route.fulfill({
                        path: "public" + url.pathname,
                        headers: { "access-control-allow-origin": "*" },
                    });
                return route.abort();
            });
            await page.goto(site);
            const frame = page.frameLocator("iframe");
            await frame.locator(".cms > section").first().waitFor();
            await page.waitForTimeout(900);
            const row = async (step) => {
                const result = await moving(frame);
                rows.push({ phone: name, way, motion, step, ...result });
                return result;
            };
            await row("opened");
            const label = await frame.locator(".kd-viewport").first().boundingBox();
            await page.touchscreen.tap(label.x + label.width / 2, label.y + 3);
            await page.waitForTimeout(400);
            await row("just tapped");
            await page.waitForTimeout(3000);
            await row("3 s after a tap");
            if (engine === chromium) {
                await swipe(page, label);
                await row("just swiped");
                await page.waitForTimeout(3000);
                await row("3 s after a swipe");
            }
            for (const selector of [".payment_actions", ".faq"]) {
                await frame.locator(selector).scrollIntoViewIfNeeded();
                await page.waitForTimeout(500);
                await row("scrolled to " + selector.slice(1));
            }
            assert.deepEqual(errors, []);
            await context.close();
        }
    await browser.close();
}
console.table(rows);
if (!probe) {
    // filled in below
}
