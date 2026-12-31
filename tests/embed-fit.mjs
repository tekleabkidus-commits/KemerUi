// Pages and single sections inside a website with a light and a dark mode, by
// script and as a plain frame. The brand has a light background and a widest
// size of 1248 pixels. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";
import { frameCode, frameHeight } from "../resources/js/studio/frame-code.ts";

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
const kept = { brand_frame: true };
const pages = {
    page: { nodes, settings: {} },
    pagekept: { nodes, settings: { theme_overrides: kept } },
    // Choices of the page itself always stay.
    chosen: {
        nodes,
        settings: {
            max_width: 900,
            theme_overrides: { background_color: "#204030", text_color: "#ffe066" },
        },
    },
    every: { nodes: all, settings: {} },
    everyclear: { nodes: clearAll, settings: {} },
    // Shared sections, embedded without a page around them.
    section: { ...promo, style: {} },
    sectionkept: { ...promo, style: kept },
    questions: faq,
};
const document_ = (id) => {
    const snapshot = {
        public_id: id,
        release: "release_1",
        origins: [site],
        settings: {
            theme: {
                colors: { background: "#f7f9fe", text: "#17243c" },
                max_content_width_px: 1248,
            },
        },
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
const plain = (id, kind) => frameCode(`${cms}/embed/${kind}/${id}`, { name: id }, [
    { width: 360, height: 900 },
    { width: 1920, height: 900 },
]);
const host = (id, { css = "", mode = "", holder = script(id) } = {}) =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:${navy};color:#fff;font:600 16px system-ui}body.day{background:#f3f4f6;color:#111}
.top{background:#07853f;color:#ffe45c;padding:20px}.strip{background:#ffe45c;height:40px}
.foot{background:#ffe45c;height:120px}${css}
</style></head><body class="${mode}"><div class="top">KEMER</div><div class="strip"></div><div class="wrap"><div class="container">${holder}</div></div><div class="foot"></div></body></html>`;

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
        await page.waitForTimeout(300);
    };
    // Left and right edge of the page inside its frame.
    const place = async () => {
        const box = await frame.locator(".cms").boundingBox();
        assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            page.viewportSize().width,
            "the website never scrolls sideways",
        );
        return [Math.round(box.x), Math.round(box.x + box.width)];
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

    const websites = { dark: [27, 42, 73], light: [243, 244, 246] };
    const white = "rgb(255, 255, 255)",
        brandInk = "rgb(23, 36, 60)",
        middle = "rgb(116, 128, 154)";
    const readable = (tone) =>
        frame.locator(".cms").evaluate((root, website) => {
            const light = (color) => {
                const [r, g, b] = color
                    .match(/[\d.]+/g)
                    .map(Number)
                    .map((n) => (n / 255 <= 0.04045 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const found = [];
            let lowest = 21,
                measured = 0;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const el = walker.currentNode.parentElement;
                if (!walker.currentNode.data.trim() || !el.getClientRects().length) continue;
                let back;
                for (let p = el; p && !back; p = p.parentElement) {
                    const css = getComputedStyle(p);
                    back =
                        css.backgroundImage !== "none" ||
                        css.position === "absolute" ||
                        css.backgroundColor !== "rgba(0, 0, 0, 0)";
                }
                // Only text that lies on the website itself.
                if (back) continue;
                measured++;
                const [a, b] = [light(getComputedStyle(el).color), light(website)];
                const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                lowest = Math.min(lowest, contrast);
                if (contrast < 3)
                    found.push(
                        `${el.closest("section")?.id} ${el.tagName}.${el.className}: ${contrast.toFixed(1)}`,
                    );
            }
            return { measured, lowest, found: [...new Set(found)] };
        }, `rgb(${websites[tone].join(", ")})`);

    // The normal look, already for what is published and pasted: the whole
    // width, no background, and text that is readable on both modes.
    for (const [width, device] of [
        [1870, "desktop"],
        [390, "phone"],
    ]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const [mode, tone] of [
            ["", "dark"],
            ["day", "light"],
        ])
            for (const kind of ["page", "section"]) {
                const folder = kind === "page" ? "pages" : "modules";
                for (const [way, holder] of [
                    ["script", script(kind, kind)],
                    ["frame", plain(kind, folder)],
                    // As pasted before this version, without a color scheme.
                    ["older-frame", plain(kind, folder).replace("color-scheme:light", "")],
                ]) {
                    const label = [kind, way, tone, device].join("-");
                    await open(kind, { mode, holder });
                    assert.deepEqual(await place(), [0, width], label);
                    assert.deepEqual(await pixel(), websites[tone], label);
                    const expected =
                        way !== "script" ? middle : tone === "dark" ? white : brandInk;
                    assert.equal(await ink(), expected, label);
                    const text = await readable(tone);
                    assert.deepEqual(text.found, [], label);
                    if (way !== "older-frame") await picture(label);
                }
                // What it looked like before, still there as a choice.
                await open(kind, { mode, holder: script(kind + "kept", kind) });
                const side = Math.max(0, (width - 1248) / 2);
                assert.deepEqual(await place(), [side, width - side]);
                assert.deepEqual(await pixel(), [247, 249, 254]);
                assert.equal(await ink(), brandInk);
                await picture([kind, "before", tone, device].join("-"));
            }
    }

    await page.setViewportSize({ width: 1870, height: 1000 });
    // The website's own light and dark switch.
    await open("page");
    for (const [day, color] of [
        [true, brandInk],
        [false, white],
    ]) {
        await page.evaluate((day) => document.body.classList.toggle("day", day), day);
        await page.waitForTimeout(500);
        assert.equal(await ink(), color);
    }
    // A website that declares a dark color scheme, and one with space at its sides.
    const scheme = { css: ":root{color-scheme:dark}" };
    await open("page", scheme);
    assert.deepEqual(await pixel(), websites.dark);
    await open("section", { ...scheme, holder: plain("section", "modules") });
    assert.deepEqual(await pixel(), websites.dark);
    await open("page", { css: ".container{padding:0 24px;max-width:1920px;margin:auto}" });
    assert.deepEqual(await place(), [24, 1846]);

    // A background, a widest size and a text color of the page itself stay.
    await open("chosen");
    assert.deepEqual(await place(), [485, 1385]);
    assert.deepEqual(await pixel(), [32, 64, 48]);
    assert.equal(await ink(), "rgb(255, 224, 102)");

    // Every section layout stays readable on both modes.
    for (const id of ["every", "everyclear"])
        for (const [way, holder] of [
            ["script", script(id)],
            ["frame", plain(id, "pages")],
        ])
            for (const [mode, tone] of [
                ["", "dark"],
                ["day", "light"],
            ]) {
                await open(id, { mode, holder });
                const text = await readable(tone);
                console.log(id, way, tone, text.measured, "texts, lowest", text.lowest.toFixed(2));
                assert.ok(text.measured > 50, id);
                assert.deepEqual(text.found, [], [id, way, tone].join(" "));
            }

    // The height of a plain frame: one number, or a formula of the window width.
    for (const [height, simple] of [
        [() => 208, true],
        [(width) => (width < 768 ? 620 - width / 4 : 300), false],
        [(width) => (width * 9) / 16, false],
    ]) {
        const samples = [360, 500, 767, 768, 1200, 1920].map((width) => ({
            width,
            height: height(width),
        }));
        assert.equal(!frameHeight(samples).formula, simple);
        html = `<!doctype html><meta name="viewport" content="width=device-width">${frameCode(cms + "/embed/pages/page", { name: "Games" }, samples)}`;
        await page.goto(site);
        for (const width of [360, 390, 700, 767, 768, 769, 1000, 1500, 1920]) {
            await page.setViewportSize({ width, height: 900 });
            const real = await page.evaluate(() => document.querySelector("iframe").offsetHeight);
            const spare = real - height(width);
            assert.ok(spare >= 0 && spare <= 8, `${width}: ${real} for ${height(width)}`);
        }
    }
    await page.setViewportSize({ width: 1870, height: 1000 });

    // A page and shared sections on one website, each from its own line. The
    // older form with an element keeps working, and an editor that dropped
    // that element does not stop the others.
    const older = `<div data-modular-cms data-module-id="questions"></div><script async src="${cms}/embed/v1/loader.js"></script>`;
    const dropped = `<script async src="${cms}/embed/v1/loader.js"></script>`;
    for (const [label, holder, expected] of [
        ["page and section", script("page") + script("questions", "section"), [".icon_navigation", ".faq"]],
        ["section and page", script("questions", "section") + script("page"), [".faq", ".icon_navigation"]],
        ["section alone", script("questions", "section"), [".faq"]],
        ["element", older, [".faq"]],
        ["dropped element", dropped + script("questions", "section") + script("page"), [".faq", ".icon_navigation"]],
    ]) {
        html = host("page", { holder });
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
    // A website builder that inserts blocks without running their scripts, and
    // changes pages without loading again: one script for the whole website.
    html = host("page", { holder: "" }).replace("</body>", dropped + "</body>");
    await page.goto(site);
    for (const [kind, id, selector] of [
        ["module", "questions", ".faq"],
        ["page", "page", ".icon_navigation"],
        ["module", "section", ".promotion_collection"],
    ]) {
        await page.evaluate(
            ([kind, id]) => {
                history.pushState({}, "", "/" + id);
                document.querySelector(".container").innerHTML =
                    `<div data-modular-cms data-${kind}-id="${id}"></div><script>window.ran = true</script>`;
            },
            [kind, id],
        );
        await frame.locator(".cms > " + selector).waitFor();
        await page.waitForFunction(() => document.querySelector("iframe").style.height !== "400px");
        assert.equal(await page.locator("iframe").count(), 1);
    }
    assert.equal(await page.evaluate(() => window.ran), undefined);

    // Leaving removes every trace of the measuring.
    await page.evaluate(
        (cms) => window[Symbol.for("modular-cms:" + cms)].destroy(),
        cms,
    );
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Embedded pages and sections fill the website and stay readable PASS");
} finally {
    await browser.close();
}
