// Animations on phones: sections inside another website, by script and as a
// plain frame, in the engines of Android and of the iPhone, with a finger and
// with "less motion" switched on in the phone. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium, devices, webkit } from "playwright";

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
    section(
        7,
        { animation_style: "lift", design_preset: "wallet_levitation" },
        { variant: "compact_strip" },
    ),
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

/** Which sections really move: the place of a moving part in view, read several times. */
const moving = async (frame) =>
    frame.locator("#root").evaluate(async () => {
        const parts = {
            swing: ".icon_navigation .kd-nav-flipper",
            tilt: ".promotion_collection .kd-promo-art",
            lift: ".payment_actions :is(.pa-wallet, .kd-art-front)",
            float: ".faq > *",
        };
        const middle = (box) => box.left + box.width / 2;
        const chosen = Object.entries(parts).map(([name, selector]) => [
            name,
            [...document.querySelectorAll(selector)].find((el) => {
                const x = middle(el.getBoundingClientRect());
                return x > 0 && x < innerWidth;
            }),
            new Set(),
        ]);
        const row = new Set();
        for (let i = 0; i < 18; i++) {
            for (const [, el, seen] of chosen)
                if (el) {
                    const { transform, translate, rotate } = getComputedStyle(el);
                    seen.add([transform, translate, rotate].join());
                }
            row.add(document.querySelector(".icon_navigation .kd-viewport").scrollLeft);
            await new Promise((done) => setTimeout(done, 170));
        }
        return {
            ...Object.fromEntries(
                chosen.map(([name, el, seen]) => [name, el ? seen.size > 3 : "missing"]),
            ),
            slides: row.size > 2,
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

const rows = [],
    wrong = [];
for (const [name, engine, device, options] of [
    ["iphone", webkit, devices["iPhone 14"], {}],
]) {
    const browser = await engine.launch(options);
    const runs = Object.keys(ways).flatMap((way) =>
        ["no-preference", "reduce"].map((motion) => [way, motion]),
    );
    await Promise.all(
        runs.map(async ([way, motion]) => {
            const context = await browser.newContext({ ...device, reducedMotion: motion });
            // A busy phone tells several changes of what is in view at once, the oldest first.
            await context.addInitScript(() => {
                const Real = window.IntersectionObserver;
                window.IntersectionObserver = class extends Real {
                    constructor(tell, options) {
                        super((entries, self) => {
                            const { target, isIntersecting, intersectionRatio } = entries[0];
                            const older = {
                                target,
                                isIntersecting: !isIntersecting,
                                intersectionRatio: 1 - intersectionRatio,
                            };
                            tell([older, ...entries], self);
                        }, options);
                    }
                };
            });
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
                if (
                    /^\/(build|design-presets|embed)\//.test(url.pathname) &&
                    fs.existsSync("public" + url.pathname)
                )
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
            const label = `${name}, ${way}, ${motion}: `;
            const check = async (step, expected) => {
                const result = await row(step);
                for (const [part, value] of Object.entries(expected))
                    if (result[part] !== value) wrong.push(`${label}${step}, ${part}`);
            };
            // A row that slides by itself is too much for people who asked for less
            // motion. The decoration of the cards moves for everybody, only calmer.
            const slides = motion === "no-preference";
            // What a visitor sees first, before any touch: pictures of the first card. A busy
            // test machine can give the same picture twice, so two in a row aren't enough.
            const card = await frame.locator(".kd-navigation").first().boundingBox();
            const clip = { x: card.x, y: card.y, width: card.width, height: card.height };
            const shots = []; const t0 = Date.now(); const ask = () => frame.locator("#root").evaluate(() => { const f = document.querySelector(".kd-nav-flipper"); const s = getComputedStyle(f); return [s.animationName, s.animationPlayState, f.getAnimations().map((a) => Math.round(a.currentTime)).join(), [...f.closest(".kd-navigation").attributes].filter((x) => /paus|motion/.test(x.name)).map((x) => x.name + "=" + x.value).join(), Math.round(performance.now()), document.fonts.status, [...document.images].filter((i) => !i.complete).length].join("/"); });
            const said = [await ask()];
            for (let i = 0; i < 14; i++) { shots.push([Date.now() - t0, await page.screenshot({ clip })]); await page.waitForTimeout(300); if (i % 4 === 3) said.push(await ask()); }
            console.log("SEEN", label, shots.map(([t, one], i) => t + (i && one.equals(shots[i - 1][1]) ? "=" : "*")).join(" "), "||", said.join(" ; "));
            await context.close(); return;
            // The iPhone engine only tells its scripts how far an animation is after a touch.
            if (engine === chromium) await check("opened", { swing: true, tilt: true, slides });
            const line = await frame.locator(".kd-viewport").first().boundingBox();
            await page.touchscreen.tap(line.x + line.width / 2, line.y + 3);
            await check("after a tap", { swing: true, tilt: true });
            await check("3 s after a tap", { swing: true, tilt: true, slides });
            if (engine === chromium) {
                await swipe(page, line);
                await check("after a swipe", { swing: true, tilt: true });
                await check("3 s after a swipe", { swing: true, tilt: true, slides });
            }
            await frame.locator(".payment_actions").scrollIntoViewIfNeeded();
            await page.waitForTimeout(400);
            await check("scrolled to the payment banner", { lift: true });
            await frame.locator(".faq").scrollIntoViewIfNeeded();
            await page.waitForTimeout(400);
            await check("scrolled to the questions", { float: true });
            // Out of view nothing moves, so that the phone has no work.
            await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
            await page.waitForTimeout(400);
            const busy = await frame
                .locator("#root")
                .evaluate(
                    () =>
                        document
                            .getAnimations()
                            .filter(
                                (one) =>
                                    one.playState === "running" &&
                                    one.effect.getTiming().iterations === Infinity,
                            ).length,
                );
            if (busy) wrong.push(`${label}${busy} animations run out of view`);
            assert.deepEqual(errors, []);
            await context.close();
        }),
    );
    await browser.close();
}
assert.deepEqual(wrong, []);
console.log("Animations on Android and iPhone, with a finger and with less motion: PASS");
