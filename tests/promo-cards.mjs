// The color cards of the promotions: Sunburst, Color Blocks and Night Lights.
// They load little, move only in view, and nothing leaves its place. Needs only
// the build. WEBKIT=1 looks at them in the engine of the iPhone as well.
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { chromium, webkit } from "playwright";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const example = read("contracts/examples/modules/M04_promotion_collection.json");
const { presets } = read("contracts/promotion_presets.json");
const { designs, boxes, people } = read("contracts/promo_cards.json");
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });

const text = (en) => ({ en });
const card = (p, more = {}) => ({
    ...example.content.items[0],
    id: p.id,
    title: text(p.title),
    summary: p.support ? text(p.support) : undefined,
    badge: text(p.value),
    artwork_preset: p.id,
    highlight_value: text(p.value),
    highlight_unit: text(p.unit),
    highlight_prefix: p.prefix ? text(p.prefix) : undefined,
    ...more,
});
const section = (design, items = presets.map((p) => card(p)), { variant = "cards_carousel", ...content } = {}) => ({
    ...example,
    id: "promotions_" + design,
    variant,
    style: {},
    content: { ...example.content, heading: text("Promotions"), items, design_preset: design, animation_style: "none", autoplay: false, ...content },
});
let nodes = [];
const html = () => {
    const snapshot = {
        public_id: "cards",
        release: "release_1",
        origins: [],
        settings: { theme: { colors: { background: "#f1f1f1", text: "#17243c" } } },
        document: { default_locale: "en", locales: ["en"], nodes },
    };
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        [entry, ...entry.imports.map((i) => manifest[i])]
            .flatMap((v) => v.css || [])
            .map((file) => `<link rel="stylesheet" href="/build/${file}">`)
            .join("") +
        `</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${entry.file}"></script></body></html>`
    );
};
// The same rules as the published pages: app/Delivery.php.
const policy =
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'; form-action 'self'";
const errors = [];
const open = async (browser, options, list) => {
    nodes = list;
    const context = await browser.newContext(options);
    const loaded = [];
    await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/")
            return route.fulfill({ contentType: "text/html", body: html(), headers: { "content-security-policy": policy } });
        if (!/^\/(build\/assets|design-presets)\//.test(url.pathname)) return route.fulfill({ status: 404 });
        loaded.push(url.pathname);
        return route.fulfill({ path: "public" + url.pathname });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && errors.push(m.text()));
    await page.goto("https://cards.invalid/");
    await page.locator(".kd-promotion").first().waitFor();
    return { page, loaded, close: () => context.close() };
};
/** What travels to a phone: code and styles are packed on the way. */
const weigh = (loaded) => {
    const kinds = { code: 0, pictures: 0, fonts: 0 };
    for (const path of new Set(loaded)) {
        const file = fs.readFileSync("public" + path);
        const code = /\.(js|css)$/.test(path);
        kinds[code ? "code" : /woff2?$/.test(path) ? "fonts" : "pictures"] += code
            ? zlib.brotliCompressSync(file, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length
            : file.length;
    }
    return Object.fromEntries(Object.entries(kinds).map(([kind, size]) => [kind, Math.round(size / 1024)]));
};
const pictures = (loaded) => loaded.filter((p) => p.includes("/people/"));
const seek = (page, ms) =>
    page.evaluate((ms) => document.getAnimations().forEach((a) => (a.pause(), (a.currentTime = ms))), ms);
const shot = async (target, name) =>
    output && target.screenshot({ path: `${output}/${name}.jpg`, type: "jpeg", quality: 80 });
/** What leaves its place, for every card of the page. */
const astray = (page) =>
    page.evaluate(() => {
        const wrong = [];
        for (const card of document.querySelectorAll(".kd-promotion")) {
            const id = card.querySelector("[data-promotion]").dataset.promotion;
            const visual = card.querySelector(".kd-promo-visual").getBoundingClientRect();
            const box = card.querySelector(".kd-box").getBoundingClientRect();
            if (box.left < visual.left || box.right > visual.right || box.top < visual.top || box.bottom > visual.bottom) wrong.push(id + " box");
            for (const words of card.querySelectorAll(".kd-box > :is(strong, span)")) {
                if (words.scrollWidth > words.clientWidth + 1 && getComputedStyle(words).display !== "inline") wrong.push(id + " words");
                const w = words.getBoundingClientRect();
                if (w.right > box.right + 1 || w.bottom > box.bottom + 1) wrong.push(id + " words outside");
            }
            const img = card.querySelector(".kd-promo-person img[src]");
            if (!img) continue;
            const person = img.getBoundingClientRect();
            const room = (card.closest(".kd-viewport") || card).getBoundingClientRect();
            if (person.top < room.top - 1) wrong.push(`${id} head ${person.top} ${room.top}`);
            if (person.left < visual.left - 1 || person.right > visual.right + 1) wrong.push(id + " person");
            if (person.top > visual.top - 20) wrong.push(id + " not taller");
        }
        return wrong;
    });

const look = async (engine, name) => {
    const browser = await engine.launch(engine === chromium && process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true };
    // One row: light at first, then only what comes near.
    {
        const { page, loaded, close } = await open(browser, phone, [section("blocks")]);
        await page.locator(".kd-box[data-run]").first().waitFor({ state: "attached" });
        await page.waitForTimeout(600);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
        assert.ok(pictures(loaded).length <= 3, `${name}: ${pictures(loaded)}`);
        const first = weigh(loaded);
        assert.ok(!loaded.some((p) => /promotions\.webp|cutouts/.test(p)));
        const running = () =>
            page.evaluate(() => [...document.querySelectorAll(".kd-promotion")].map((c) => c.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length));
        const at = await running();
        assert.ok(at[0] > 20, `${name}: ${at}`);
        assert.deepEqual(at.slice(3).filter(Boolean), [], `${name}: a card out of view rests`);
        for (const one of await page.locator(".kd-promotion").all()) {
            await one.evaluate((el) => {
                const row = el.closest(".kd-viewport");
                row.scrollLeft += el.getBoundingClientRect().left - row.getBoundingClientRect().left;
            });
            await one.locator(".kd-promo-person img[src]").waitFor({ state: "attached" });
        }
        await page.waitForTimeout(500);
        assert.equal(new Set(pictures(loaded)).size, presets.length);
        assert.equal((await running())[0], 0, `${name}: the first card rests once it is gone`);
        // Each person once, and never in the heavier format as well.
        assert.ok(pictures(loaded).every((p) => p.endsWith(".avif")), `${name}: ${pictures(loaded)}`);
        // Sharp: no fewer pixels in the picture than on the screen.
        const thin = await page.evaluate(() =>
            [...document.querySelectorAll(".kd-promo-person img[src]")]
                .filter((img) => img.naturalWidth < img.getBoundingClientRect().width * devicePixelRatio * 0.98)
                .map((img) => img.currentSrc),
        );
        assert.deepEqual(thin, [], `${name}: soft pictures`);
        const whole = weigh(loaded);
        console.log(`${name}, in KB: at first`, first, `all ${presets.length} cards`, whole);
        assert.ok(first.pictures < 40 && whole.pictures < 165 && whole.code < 150, `${name}: too heavy`);
        const moved = await page.evaluate(
            () =>
                new Promise((done) => {
                    let sum = 0;
                    if (!PerformanceObserver.supportedEntryTypes.includes("layout-shift")) return done(0);
                    new PerformanceObserver((list) => {
                        for (const shift of list.getEntries()) sum += shift.value;
                    }).observe({ type: "layout-shift", buffered: true });
                    setTimeout(() => done(sum), 200);
                }),
        );
        assert.ok(moved < 0.02, `${name}: the page jumps, ${moved}`);
        assert.deepEqual(await astray(page), [], name);
        await close();
    }
    // A plain screen and a smaller size: small pictures, whole heads.
    {
        const row = { ...section("night"), style: { size: { all: 74 } } };
        const { page, loaded, close } = await open(browser, { ...phone, viewport: { width: 360, height: 740 }, deviceScaleFactor: 1.5 }, [row]);
        await page.locator(".kd-box[data-run]").first().waitFor({ state: "attached" });
        await page.waitForTimeout(600);
        assert.ok(pictures(loaded).length && pictures(loaded).every((p) => p.endsWith("-s.avif")), `${name}: ${pictures(loaded)}`);
        assert.deepEqual(await astray(page), [], name + " at 74%");
        await seek(page, 6500);
        await shot(page, `${name}-74`);
        await close();
    }
    for (const design of designs) {
        const { page, close } = await open(browser, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 }, [section(design)]);
        const row = page.locator(".kd-viewport");
        for (const [i, x] of [0, 1150, 2300, 3400].entries()) {
            await row.evaluate((el, x) => (el.scrollLeft = x), x);
            await page.waitForTimeout(700);
            await seek(page, [3000, 6500, 2400, 3300][i]);
            await shot(row, `${name}-${design}-${i}`);
        }
        assert.deepEqual(await astray(page), [], `${name} ${design}`);
        await close();
    }
    // In a grid, and with the choices of single cards: another person, box and word.
    {
        const items = boxes.map((b, i) => card(presets[i % presets.length], { id: b.key, box_animation: b.key, person_preset: people[i * 4].id, design_preset: designs[i % 3], highlight_value: text(i % 2 ? "ሁለት ሚሊዮን" : "1000%"), highlight_unit: text("ተመላሽ ገንዘብ"), box_word: text("አሸነፉ") }));
        const { page, close } = await open(browser, phone, [section("night", items, { variant: "cards_grid" })]);
        for (const b of boxes) {
            const one = page.locator(`.kd-promotion:has([data-promotion="${b.key}"])`);
            await one.scrollIntoViewIfNeeded();
            await one.locator(".kd-box[data-run]").waitFor({ state: "attached" });
        }
        await page.waitForTimeout(400);
        assert.deepEqual(await astray(page), [], name);
        await seek(page, 6500);
        if (output) await page.screenshot({ path: `${output}/${name}-grid.jpg`, type: "jpeg", quality: 60, fullPage: true });
        await close();
    }
    // Less motion: the words stand still and can be read.
    {
        const { page, close } = await open(browser, { ...phone, reducedMotion: "reduce" }, [section("sunburst")]);
        await page.waitForTimeout(1000);
        const words = page.locator(".kd-box strong").first();
        assert.equal(await words.evaluate((el) => getComputedStyle(el).opacity), "1");
        assert.equal(await page.evaluate(() => document.querySelector(".kd-promotion").getAnimations({ subtree: true }).length), 0);
        await shot(page, `${name}-calm`);
        await close();
    }
    await browser.close();
};
await look(chromium, "chrome");
if (process.env.WEBKIT) await look(webkit, "iphone");
assert.deepEqual(errors, []);
console.log("The color cards are light, move in view and keep their place");
