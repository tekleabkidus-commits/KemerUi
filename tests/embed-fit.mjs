// A page inside a website that looks like the real one: a dark site whose
// content stands in a centered container of 80 percent. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const catalog = read("contracts/module_catalogue.json").modules;
const site = "https://site.invalid",
    cms = "https://cms.invalid";
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const navy = "#1b2a49";

const module = (number, change = {}) => {
    const m = catalog[number - 1];
    const n = read("contracts/examples/modules/" + m.id + "_" + m.type_key + ".json");
    return {
        ...n,
        ...change,
        content: { ...n.content, ...change.content },
        style: { ...n.style, ...change.style },
    };
};
const words = (en) => ({ en });
const games = ["Minesweeper", "Zeppelin", "Keno Express", "Chicken Road", "Aviator", "Ninja Crash"];
const nav = module(3, { style: { background_color: "#142a3e" } });
nav.content.items = games.map((name, i) => ({
    ...structuredClone(nav.content.items[0]),
    id: "game_" + i,
    label: words(name),
}));
const promo = module(4, { variant: "cards_grid", style: { background_color: "transparent" } });
promo.content.heading = words("Promotions");
promo.content.items = ["10% Cashback", "2 Million Birr Daily Gifts", "2 Goals Ahead"].map(
    (title, i) => ({
        ...structuredClone(promo.content.items[0]),
        id: "promo_" + i,
        title: words(title),
    }),
);
const balance = module(7, { style: { background_color: "transparent" } });
balance.content.heading = words("Your balance. Your control.");
const faq = module(9, { style: { background_color: "#142a3e" } });
const nodes = [nav, promo, balance, faq];
const fitted = { full_width: true, theme_overrides: { background_color: "transparent" } };
const all = catalog.flatMap((family, index) =>
    family.variants.map(({ key }) => {
        const n = module(index + 1, { variant: key });
        n.id += "_" + key;
        if (n.type_key === "sticky_actions") n.content.mobile_only = false;
        if (n.type_key === "countdown") n.content.ends_at = "2099-01-01T00:00:00Z";
        return n;
    }),
);
const clearAll = all.map((n) => ({
    ...n,
    style: { ...n.style, background_color: "transparent" },
}));
const pages = {
    before: { nodes, settings: {} },
    after: { nodes, settings: fitted },
    chosen: {
        nodes,
        settings: {
            ...fitted,
            theme_overrides: { background_color: "transparent", text_color: "#ffe066" },
        },
    },
    every: { nodes: all, settings: fitted },
    everyclear: { nodes: clearAll, settings: fitted },
    // Shared sections, embedded without a page around them.
    section: faq,
    clearsection: promo,
};
const document_ = (id) => {
    const snapshot = {
        public_id: id,
        release: "release_1",
        origins: [site],
        settings: { theme: { colors: { background: "#f7f9fe", text: "#17243c" } } },
        document: { default_locale: "en", locales: ["en"], ...pages[id] },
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
const script = (id, kind = "page") =>
    `<script async src="${cms}/embed/v1/loader.js?${kind}=${id}"></script>`;
const host = (id, { css = "", holder = script(id) } = {}) =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:${navy};color:#fff;font:600 16px system-ui}body.day{background:#fff;color:#111}
iframe{max-width:100%}
.top{background:#07853f;color:#ffe45c;padding:20px}.strip{background:#ffe45c;height:40px}
.container{width:80%;margin:0 auto}.foot{background:#ffe45c;height:120px}${css}
</style></head><body><div class="top">KEMER</div><div class="strip"></div><div class="wrap"><div class="container">${holder}</div></div><div class="foot"></div></body></html>`;

const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const page = await browser.newPage({
        viewport: { width: 1870, height: 1000 },
        reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let html;
    await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin === site) return route.fulfill({ contentType: "text/html", body: html });
        if (url.origin !== cms) return route.abort();
        const [, kind, id] = url.pathname.match(/^\/embed\/(pages|modules)\/(\w+)$/) || [];
        if (id && (kind === "modules") !== (pages[id].kind === "module"))
            return route.fulfill({ status: 404, body: "" });
        if (id) return route.fulfill({ contentType: "text/html", body: document_(id) });
        if (/^\/(build\/assets|design-presets)\//.test(url.pathname) || url.pathname === "/embed/v1/loader.js")
            return route.fulfill({
                path: "public" + url.pathname,
                headers: { "access-control-allow-origin": "*" },
            });
        return route.abort();
    });
    const frame = page.frameLocator("iframe");
    const open = async (id, options) => {
        html = host(id, options);
        await page.goto(site);
        await frame.locator(".cms > section").first().waitFor();
        await page.waitForFunction(() => document.querySelector("iframe").style.height !== "400px");
        await page.waitForTimeout(400);
    };
    // Left and right edge of the frame, and whether the website scrolls sideways.
    const place = () =>
        page.evaluate(() => {
            const box = document.querySelector("iframe").getBoundingClientRect();
            return {
                left: Math.round(box.left),
                right: Math.round(box.right),
                window: document.documentElement.clientWidth,
                sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            };
        });
    const full = async (label) => {
        const at = await place();
        assert.deepEqual(
            at,
            { left: 0, right: at.window, window: at.window, sideways: false },
            label + " " + JSON.stringify(at),
        );
    };
    const ink = (selector = ".cms") =>
        frame.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
    const picture = async (name) => {
        if (output) await page.screenshot({ path: `${output}/embed-${name}.png`, fullPage: true });
    };
    // The color of the website or the page, half way down the left edge of the
    // Promotions heading, where no section paints anything.
    const pixel = async () => {
        const box = await frame.locator(".promotion_collection").boundingBox();
        await page.evaluate((y) => window.scrollTo(0, y), box.y + (await page.evaluate(() => scrollY)) - 100);
        const now = await frame.locator(".promotion_collection").boundingBox();
        const { data } = await sharp(
            await page.screenshot({ clip: { x: now.x + 3, y: now.y + 3, width: 1, height: 1 } }),
        )
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        await page.evaluate(() => window.scrollTo(0, 0));
        return [...data].slice(0, 3);
    };

    for (const [name, width] of [
        ["desktop", 1870],
        ["phone", 390],
    ]) {
        await page.setViewportSize({ width, height: 1000 });
        await open("before");
        const at = await place();
        assert.ok(Math.abs(at.right - at.left - at.window * 0.8) <= 1, JSON.stringify(at));
        assert.deepEqual(await pixel(), [247, 249, 254], "a page without the settings is unchanged");
        assert.equal(await ink(), "rgb(23, 36, 60)");
        await picture(name + "-before");
        await open("after");
        await full(name);
        assert.deepEqual(await pixel(), [27, 42, 73], "the website shows through");
        assert.equal(await ink(), "rgb(255, 255, 255)");
        await picture(name + "-after");
    }

    await page.setViewportSize({ width: 1870, height: 1000 });
    await open("after");
    for (const width of [1000, 390, 1440, 1870]) {
        await page.setViewportSize({ width, height: 1000 });
        await page.waitForTimeout(300);
        await full("resized to " + width);
    }
    // The website's own light and dark switch.
    await page.evaluate(() => document.body.classList.add("day"));
    await page.waitForTimeout(500);
    assert.equal(await ink(), "rgb(23, 36, 60)");
    assert.deepEqual(await pixel(), [255, 255, 255]);
    await picture("desktop-after-light");
    await page.evaluate(() => document.body.classList.remove("day"));
    await page.waitForTimeout(500);
    assert.equal(await ink(), "rgb(255, 255, 255)");

    // Websites that declare a dark color scheme, read from right to left, or
    // place the script inside flexible columns.
    for (const [label, options] of Object.entries({
        "dark scheme": { css: ":root{color-scheme:dark}" },
        "right to left": { css: "body{direction:rtl}" },
        "flexible row": { css: ".wrap{display:flex}.container{flex:1 1 auto;width:auto;margin:0 90px}" },
        "grid": { css: ".wrap{display:grid;grid-template-columns:100px auto 60px}.container{width:auto;grid-column:2;margin:0}" },
        "padded container": { css: ".container{padding:0 24px;border-left:3px solid red}" },
    })) {
        await page.setViewportSize({ width: 1500, height: 1000 });
        await open("after", options);
        await full(label);
        assert.deepEqual(await pixel(), [27, 42, 73], label);
        await page.setViewportSize({ width: 900, height: 1000 });
        await page.waitForTimeout(300);
        await full(label + ", narrower");
    }

    // A container that hides what sticks out: stop at its edge instead of being cut.
    await page.setViewportSize({ width: 1500, height: 1000 });
    await open("after", {
        css: ".wrap{width:90%;margin:auto;overflow:hidden}",
    });
    assert.deepEqual(await place(), { left: 75, right: 1425, window: 1500, sideways: false });

    // Its own text color wins over the automatic one.
    await open("chosen");
    assert.equal(await ink(), "rgb(255, 224, 102)");

    // Every section layout stays readable on the dark website.
    for (const id of ["every", "everyclear"]) {
        await open(id);
        await full(id);
        const low = await frame.locator(".cms").evaluate((root) => {
            const light = (color) => {
                const [r, g, b] = color
                    .match(/[\d.]+/g)
                    .map(Number)
                    .map((n) => (n / 255 <= 0.04045 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const found = [];
            let measured = 0;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const el = walker.currentNode.parentElement;
                if (!walker.currentNode.data.trim() || !el.getClientRects().length) continue;
                let back;
                for (let p = el; p && !back; p = p.parentElement) {
                    const css = getComputedStyle(p);
                    if (css.backgroundImage !== "none") back = "picture";
                    else if (css.position === "absolute") back = "picture";
                    else if (css.backgroundColor !== "rgba(0, 0, 0, 0)") back = css.backgroundColor;
                }
                // Only text that lies on the website itself.
                if (back) continue;
                measured++;
                const [a, b] = [light(getComputedStyle(el).color), light("rgb(27, 42, 73)")];
                const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                if (contrast < 4.5)
                    found.push(
                        `${el.closest("section")?.id} ${el.tagName}.${el.className}: ${contrast.toFixed(1)}`,
                    );
            }
            return { measured, found: [...new Set(found)] };
        });
        console.log(id, low.measured, "texts on the website itself");
        assert.ok(low.measured > 50, id);
        assert.deepEqual(low.found, [], id);
    }

    // A page and shared sections on one website, each from its own line. The
    // older form with an element keeps working, and an editor that dropped
    // that element does not stop the others.
    const older = `<div data-modular-cms data-module-id="section"></div><script async src="${cms}/embed/v1/loader.js"></script>`;
    const dropped = `<script async src="${cms}/embed/v1/loader.js"></script>`;
    for (const [label, holder, expected] of [
        ["page and section", script("before") + script("section", "section"), [".icon_navigation", ".faq"]],
        ["section and page", script("section", "section") + script("before"), [".faq", ".icon_navigation"]],
        ["section alone", script("section", "section"), [".faq"]],
        ["element", older, [".faq"]],
        ["dropped element", dropped + script("section", "section") + script("before"), [".faq", ".icon_navigation"]],
    ]) {
        html = host("before", { holder });
        await page.goto(site);
        await page.waitForFunction(
            (count) =>
                [...document.querySelectorAll("iframe")].filter((f) => f.style.height !== "400px")
                    .length === count,
            expected.length,
        );
        assert.equal(await page.locator("iframe").count(), expected.length, label);
        for (const [i, selector] of expected.entries())
            await page.locator("iframe").nth(i).contentFrame().locator(".cms > " + selector).waitFor();
        await picture(label.replaceAll(" ", "-"));
    }
    // Text of a transparent section follows the website as well.
    await open("before", { holder: script("clearsection", "section") });
    assert.equal(await ink(), "rgb(255, 255, 255)");
    assert.deepEqual(await pixel(), [27, 42, 73]);

    // Leaving removes every trace of the measuring.
    await page.evaluate(
        (cms) => window[Symbol.for("modular-cms:" + cms)].destroy(),
        cms,
    );
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Full width and transparent pages on a dark website PASS");
} finally {
    await browser.close();
}
